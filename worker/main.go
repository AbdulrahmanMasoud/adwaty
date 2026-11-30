// Command worker runs the CPU-heavy tools (OCR now; background removal and
// Office conversion next) behind one queue, so they never starve the site.
//
// It is an internal service: only the Next.js app calls it, with a shared
// token. Files are processed in memory and never written to disk.
package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"sync/atomic"
	"syscall"
	"time"
)

type config struct {
	addr        string
	token       string
	concurrency int
	queue       int
	maxBytes    int64
	maxPixels   int
	waitLimit   time.Duration
	jobLimit    time.Duration
	tesseract   string
	ortLib      string
	gotenberg   string
	// office files are often bigger than photos
	officeMaxBytes int64
	bgModel        string
	threads        int
}

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func envInt(k string, def int) int {
	if n, err := strconv.Atoi(os.Getenv(k)); err == nil && n > 0 {
		return n
	}
	return def
}

func loadConfig() config {
	return config{
		addr:  ":" + env("PORT", "8080"),
		token: os.Getenv("WORKER_TOKEN"),
		// 2-core VPS: one heavy job at a time leaves a core for the site
		concurrency: envInt("WORKER_CONCURRENCY", 1),
		queue:       envInt("WORKER_QUEUE", 8),
		maxBytes:    int64(envInt("WORKER_MAX_MB", 10)) << 20,
		maxPixels:   envInt("WORKER_MAX_MEGAPIXELS", 40) * 1_000_000,
		// Cloudflare drops requests after 100 s, so wait + job stay under it
		waitLimit: time.Duration(envInt("WORKER_WAIT_SECONDS", 45)) * time.Second,
		jobLimit:  time.Duration(envInt("WORKER_JOB_SECONDS", 40)) * time.Second,
		tesseract: env("TESSERACT_BIN", "tesseract"),
		ortLib:    env("ORT_LIB", "/usr/local/lib/libonnxruntime.so"),
		// internal URL of the Gotenberg service; empty turns office-to-pdf off
		gotenberg:      os.Getenv("GOTENBERG_URL"),
		officeMaxBytes: int64(envInt("WORKER_OFFICE_MAX_MB", 25)) << 20,
		bgModel:        os.Getenv("BG_MODEL"),
		// threads per model run; the gate already limits runs
		threads: envInt("WORKER_THREADS", 2),
	}
}

type server struct {
	cfg  config
	gate *Gate
	seg  atomic.Pointer[Segmenter] // nil until the model has loaded
	log  *slog.Logger
}

func newServer(cfg config, log *slog.Logger) *server {
	return &server{cfg: cfg, gate: NewGate(cfg.concurrency, cfg.queue), log: log}
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", s.health)
	mux.Handle("POST /v1/ocr", s.auth(http.HandlerFunc(s.ocr)))
	mux.Handle("POST /v1/remove-bg", s.auth(http.HandlerFunc(s.removeBg)))
	mux.Handle("POST /v1/office-to-pdf", s.auth(http.HandlerFunc(s.officeToPDF)))
	return mux
}

func (s *server) auth(next http.Handler) http.Handler {
	want := []byte("Bearer " + s.cfg.token)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got := []byte(r.Header.Get("Authorization"))
		if s.cfg.token == "" || subtle.ConstantTimeCompare(got, want) != 1 {
			writeErr(w, http.StatusUnauthorized, "unauthorized")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *server) health(w http.ResponseWriter, _ *http.Request) {
	running, waiting := s.gate.Stats()
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true, "running": running, "waiting": waiting,
		"removeBg": s.seg.Load() != nil,
		"office":   s.cfg.gotenberg != "",
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// writeErr sends {"error": code}; the app maps codes to translated messages.
func writeErr(w http.ResponseWriter, status int, code string) {
	writeJSON(w, status, map[string]string{"error": code})
}

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg := loadConfig()
	// `worker healthcheck` for Docker HEALTHCHECK (the image has no curl)
	if len(os.Args) > 1 && os.Args[1] == "healthcheck" {
		res, err := http.Get("http://127.0.0.1" + cfg.addr + "/health")
		if err != nil || res.StatusCode != http.StatusOK {
			os.Exit(1)
		}
		os.Exit(0)
	}
	if cfg.token == "" {
		log.Error("WORKER_TOKEN is required")
		os.Exit(1)
	}
	app := newServer(cfg, log)
	if cfg.bgModel != "" {
		// loading takes several seconds; serve OCR meanwhile
		go func() {
			started := time.Now()
			seg, err := NewSegmenter(cfg.ortLib, cfg.bgModel, cfg.threads)
			if err != nil {
				log.Error("remove-bg model", "err", err) // remove-bg stays "unavailable"
				return
			}
			app.seg.Store(seg)
			log.Info("remove-bg model loaded", "ms", time.Since(started).Milliseconds())
		}()
	}
	srv := &http.Server{
		Addr:              cfg.addr,
		Handler:           app.routes(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       60 * time.Second,
		WriteTimeout:      cfg.waitLimit + cfg.jobLimit + 15*time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	go func() {
		log.Info("listening", "addr", cfg.addr, "concurrency", cfg.concurrency, "queue", cfg.queue)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("server", "err", err)
			os.Exit(1)
		}
	}()
	<-ctx.Done()
	// Let running jobs finish before the container is replaced
	shutdown, cancel := context.WithTimeout(context.Background(), cfg.jobLimit+5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdown)
}
