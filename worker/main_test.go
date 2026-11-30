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
