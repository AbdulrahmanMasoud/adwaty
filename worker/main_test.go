package main

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestGateQueueAndBusy(t *testing.T) {
	g := NewGate(1, 1)
	release, err := g.Acquire(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	// second caller waits in the queue
	got := make(chan error, 1)
	go func() {
		r, err := g.Acquire(context.Background())
		if err == nil {
			r()
		}
		got <- err
	}()
	time.Sleep(20 * time.Millisecond)
	if run, wait := g.Stats(); run != 1 || wait != 1 {
		t.Fatalf("stats = %d running, %d waiting", run, wait)
	}
	// third is turned away
	if _, err := g.Acquire(context.Background()); err != ErrBusy {
		t.Fatalf("want ErrBusy, got %v", err)
	}
	release()
	if err := <-got; err != nil {
		t.Fatal(err)
	}
	if run, wait := g.Stats(); run != 0 || wait != 0 {
		t.Fatalf("not drained: %d %d", run, wait)
	}
}

func TestGateWaitTimeout(t *testing.T) {
	g := NewGate(1, 5)
	release, _ := g.Acquire(context.Background())
	defer release()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	if _, err := g.Acquire(ctx); err == nil {
		t.Fatal("want timeout")
	}
	if _, wait := g.Stats(); wait != 0 {
		t.Fatalf("timed-out waiter still counted: %d", wait)
	}
}

func TestParseLangs(t *testing.T) {
	for q, ok := range map[string]bool{
		"ara": true, "ara+eng": true, "": false, "xxx": false,
		"ara+ara": false, "ara+eng+fra+spa": false, "ara;rm": false,
	} {
		if _, got := parseLangs(q); got != ok {
			t.Errorf("parseLangs(%q) = %v", q, got)
		}
	}
}

func pngBytes(w, h int) []byte {
	var b bytes.Buffer
	_ = png.Encode(&b, image.NewGray(image.Rect(0, 0, w, h)))
	return b.Bytes()
}

func testServer(t *testing.T) http.Handler {
	t.Helper()
	// stand-in for tesseract: echo the language it was given
	bin := filepath.Join(t.TempDir(), "tesseract")
	script := "#!/bin/sh\ncat >/dev/null\nprintf 'hello %s\\f' \"$4\"\n"
	if err := os.WriteFile(bin, []byte(script), 0o755); err != nil {
		t.Fatal(err)
	}
	cfg := loadConfig()
	cfg.token = "secret"
	cfg.tesseract = bin
	cfg.maxBytes = 1 << 20
	cfg.maxPixels = 1000 * 1000
	return newServer(cfg, slog.New(slog.NewTextHandler(io.Discard, nil))).routes()
}

func post(h http.Handler, query string, body []byte, token string) *httptest.ResponseRecorder {
	req := httptest.NewRequest("POST", "/v1/ocr?"+query, bytes.NewReader(body))
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestOCRHandler(t *testing.T) {
	h := testServer(t)
	small := pngBytes(10, 10)
	cases := []struct {
		name, query, token string
		body               []byte
		status             int
		code               string
	}{
		{"no token", "lang=ara", "", small, 401, "unauthorized"},
		{"wrong token", "lang=ara", "nope", small, 401, "unauthorized"},
		{"bad lang", "lang=klingon", "secret", small, 400, "bad_lang"},
		{"not an image", "lang=ara", "secret", []byte("hello"), 415, "unsupported"},
		{"too many pixels", "lang=ara", "secret", pngBytes(1100, 1000), 413, "too_many_pixels"},
		{"too big", "lang=ara", "secret", bytes.Repeat([]byte{1}, 2<<20), 413, "too_big"},
	}
	for _, c := range cases {
		rec := post(h, c.query, c.body, c.token)
		var got map[string]string
		_ = json.Unmarshal(rec.Body.Bytes(), &got)
		if rec.Code != c.status || got["error"] != c.code {
			t.Errorf("%s: %d %v", c.name, rec.Code, got)
		}
	}

	rec := post(h, "lang=ara%2Beng&layout=block", small, "secret")
	var ok struct{ Text string }
	_ = json.Unmarshal(rec.Body.Bytes(), &ok)
	if rec.Code != 200 || ok.Text != "hello ara+eng" {
		t.Fatalf("ok: %d %q", rec.Code, rec.Body.String())
	}
}

func TestTensorNormalises(t *testing.T) {
	src := image.NewNRGBA(image.Rect(0, 0, 3, 2))
	for i := range src.Pix {
		src.Pix[i] = 255
	}
	out := tensor(src, 4)
	if len(out) != 3*4*4 {
		t.Fatalf("len %d", len(out))
	}
	// white → (1 - mean) / std in every channel plane
	for c := 0; c < 3; c++ {
		want := (1 - bgMean[c]) / bgStd[c]
		if got := out[c*16+5]; got < want-1e-5 || got > want+1e-5 {
			t.Errorf("channel %d = %v, want %v", c, got, want)
		}
	}
}

func TestMaskImageStretchesAndScales(t *testing.T) {
	// left half 0.2, right half 0.6 → stretched to 0 and 255
	prob := []float32{0.2, 0.6, 0.2, 0.6}
	m := maskImage(prob, 2, 4, 2)
	if m.Bounds().Dx() != 4 || m.Bounds().Dy() != 2 {
		t.Fatalf("size %v", m.Bounds())
	}
	if m.GrayAt(0, 0).Y != 0 || m.GrayAt(3, 1).Y != 255 {
		t.Fatalf("edges %d %d", m.GrayAt(0, 0).Y, m.GrayAt(3, 1).Y)
	}
}

func TestRemoveBgWithoutModel(t *testing.T) {
	rec := httptest.NewRecorder()
	req := httptest.NewRequest("POST", "/v1/remove-bg", bytes.NewReader(pngBytes(4, 4)))
	req.Header.Set("Authorization", "Bearer secret")
	testServer(t).ServeHTTP(rec, req)
	if rec.Code != 503 {
		t.Fatalf("got %d", rec.Code)
	}
}

// Runs the real model when BG_MODEL and ORT_LIB point at it.
func TestRemoveBgModel(t *testing.T) {
	model, lib := os.Getenv("BG_MODEL"), os.Getenv("ORT_LIB")
	if model == "" || lib == "" {
		t.Skip("BG_MODEL / ORT_LIB not set")
	}
	seg, err := NewSegmenter(lib, model, 2)
	if err != nil {
		t.Fatal(err)
	}
	// dark square on white: the square is the subject
	img := image.NewNRGBA(image.Rect(0, 0, 300, 200))
	for i := range img.Pix {
		img.Pix[i] = 255
	}
	for y := 60; y < 140; y++ {
		for x := 110; x < 190; x++ {
			o := img.PixOffset(x, y)
			img.Pix[o], img.Pix[o+1], img.Pix[o+2] = 200, 30, 30
		}
	}
	m, err := seg.Mask(context.Background(), img)
	if err != nil {
		t.Fatal(err)
	}
	if m.GrayAt(150, 100).Y < 200 || m.GrayAt(10, 10).Y > 50 {
		t.Fatalf("centre %d corner %d", m.GrayAt(150, 100).Y, m.GrayAt(10, 10).Y)
	}
}

// fakeGotenberg checks the multipart request the way Gotenberg reads it and
// answers by file name: "bad" → 400, otherwise a tiny PDF.
func fakeGotenberg(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/forms/libreoffice/convert" {
			http.NotFound(w, r)
			return
		}
		f, h, err := r.FormFile("files")
		if err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		b, _ := io.ReadAll(f)
		if string(b) == "bad" {
			http.Error(w, "corrupted", 400)
			return
		}
		w.Header().Set("Content-Type", "application/pdf")
		_, _ = w.Write([]byte("%PDF-1.7 " + h.Filename))
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestOfficeToPDF(t *testing.T) {
	g := fakeGotenberg(t)
	cfg := loadConfig()
	cfg.token = "secret"
	cfg.gotenberg = g.URL
	cfg.officeMaxBytes = 1 << 10
	h := newServer(cfg, slog.New(slog.NewTextHandler(io.Discard, nil))).routes()
	send := func(ext, body string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "/v1/office-to-pdf?ext="+ext, bytes.NewReader([]byte(body)))
		req.Header.Set("Authorization", "Bearer secret")
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec
	}
	if rec := send("docx", "hello"); rec.Code != 200 || rec.Body.String() != "%PDF-1.7 document.docx" {
		t.Fatalf("ok: %d %q", rec.Code, rec.Body.String())
	}
	if rec := send("exe", "hello"); rec.Code != 400 {
		t.Fatalf("bad type: %d", rec.Code)
	}
	if rec := send("docx", "bad"); rec.Code != 422 {
		t.Fatalf("unreadable: %d", rec.Code)
	}
	if rec := send("docx", string(bytes.Repeat([]byte("x"), 2<<10))); rec.Code != 413 {
		t.Fatalf("too big: %d", rec.Code)
	}
	cfg.gotenberg = ""
	h = newServer(cfg, slog.New(slog.NewTextHandler(io.Discard, nil))).routes()
	if rec := send("docx", "hello"); rec.Code != 503 {
		t.Fatalf("off: %d", rec.Code)
	}
}
