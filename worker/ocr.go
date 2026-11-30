package main

import (
	"bytes"
	"context"
	"errors"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"time"
)

// OCRLangs are the traineddata packs installed in the image (see Dockerfile).
// The app offers the same list; anything else is rejected before exec.
var OCRLangs = map[string]bool{
	"ara": true, "eng": true, "fra": true, "spa": true,
	"deu": true, "por": true, "tur": true, "ind": true,
}

// page segmentation modes the app may ask for
var ocrLayouts = map[string]string{
	"auto":  "3", // columns, headings, paragraphs
	"block": "6", // one uniform block: receipts, screenshots
}

func parseLangs(q string) (string, bool) {
	parts := strings.Split(q, "+")
	if q == "" || len(parts) > 3 {
		return "", false
	}
	seen := map[string]bool{}
	for _, p := range parts {
		if !OCRLangs[p] || seen[p] {
			return "", false
		}
		seen[p] = true
	}
	return q, true
}

// readImage reads a JPEG or PNG body and checks its size before any work.
func (s *server) readImage(w http.ResponseWriter, r *http.Request) ([]byte, int, string) {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, s.cfg.maxBytes))
	var tooBig *http.MaxBytesError
	switch {
	case errors.As(err, &tooBig):
		return nil, http.StatusRequestEntityTooLarge, "too_big"
	case err != nil:
		return nil, http.StatusBadRequest, "bad_body"
	}
	cfg, _, err := image.DecodeConfig(bytes.NewReader(body))
	if err != nil {
		return nil, http.StatusUnsupportedMediaType, "unsupported"
	}
	if cfg.Width*cfg.Height > s.cfg.maxPixels {
		return nil, http.StatusRequestEntityTooLarge, "too_many_pixels"
	}
	return body, 0, ""
}

func (s *server) ocr(w http.ResponseWriter, r *http.Request) {
	langs, ok := parseLangs(r.URL.Query().Get("lang"))
	if !ok {
		writeErr(w, http.StatusBadRequest, "bad_lang")
		return
	}
	psm, ok := ocrLayouts[r.URL.Query().Get("layout")]
	if !ok {
		psm = ocrLayouts["auto"]
	}
	img, status, code := s.readImage(w, r)
	if img == nil {
		writeErr(w, status, code)
		return
	}

	queued := time.Now()
	waitCtx, cancelWait := context.WithTimeout(r.Context(), s.cfg.waitLimit)
	release, err := s.gate.Acquire(waitCtx)
	cancelWait()
	if err != nil {
		if r.Context().Err() == nil {
			writeErr(w, http.StatusServiceUnavailable, "busy")
		}
		return
	}
	defer release()

	started := time.Now()
	text, err := s.runTesseract(r.Context(), img, langs, psm)
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		writeErr(w, http.StatusGatewayTimeout, "timeout")
		return
	case r.Context().Err() != nil:
		return // the visitor left; nothing to send
	case err != nil:
		s.log.Error("ocr", "err", err)
		writeErr(w, http.StatusInternalServerError, "failed")
		return
	}
	s.log.Info("ocr", "lang", langs, "bytes", len(img),
		"wait_ms", started.Sub(queued).Milliseconds(),
		"ms", time.Since(started).Milliseconds())
	writeJSON(w, http.StatusOK, map[string]any{
		"text": text,
		"ms":   time.Since(started).Milliseconds(),
	})
}

// tesseract ends pages with a form feed and wraps mixed-direction runs in
// invisible LRM/RLM marks that get in the way when the text is pasted.
var cleanText = strings.NewReplacer("\f", "", "\u200e", "", "\u200f", "")

func (s *server) runTesseract(parent context.Context, img []byte, langs, psm string) (string, error) {
	ctx, cancel := context.WithTimeout(parent, s.cfg.jobLimit)
	defer cancel()
	cmd := exec.CommandContext(ctx, s.cfg.tesseract, "stdin", "stdout",
		"-l", langs, "--psm", psm)
	// One thread per job: the gate decides how many run, not OpenMP
	cmd.Env = append(os.Environ(), "OMP_THREAD_LIMIT=1")
	cmd.Stdin = bytes.NewReader(img)
	var out, stderr bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		msg := stderr.String()
		if len(msg) > 500 {
			msg = msg[:500]
		}
		return "", errors.New(err.Error() + ": " + msg)
	}
	return strings.TrimSpace(cleanText.Replace(out.String())), nil
}
