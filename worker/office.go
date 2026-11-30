package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"mime/multipart"
	"net/http"
	"time"
)

// OfficeExts are the formats the app sends to LibreOffice (through Gotenberg).
var OfficeExts = map[string]bool{
	"doc": true, "docx": true, "odt": true, "rtf": true,
	"xls": true, "xlsx": true, "ods": true,
	"ppt": true, "pptx": true, "odp": true,
}

// officeToPDF forwards one file to Gotenberg's LibreOffice route, inside the
// same queue as the other heavy jobs, and streams the PDF back.
func (s *server) officeToPDF(w http.ResponseWriter, r *http.Request) {
	if s.cfg.gotenberg == "" {
		writeErr(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	ext := r.URL.Query().Get("ext")
	if !OfficeExts[ext] {
		writeErr(w, http.StatusBadRequest, "bad_type")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, s.cfg.officeMaxBytes))
	var tooBig *http.MaxBytesError
	switch {
	case errors.As(err, &tooBig):
		writeErr(w, http.StatusRequestEntityTooLarge, "too_big")
		return
	case err != nil || len(body) == 0:
		writeErr(w, http.StatusBadRequest, "bad_body")
		return
	}

	release, ok := s.acquire(w, r)
	if !ok {
		return
	}
	defer release()

	started := time.Now()
	ctx, cancel := context.WithTimeout(r.Context(), s.cfg.jobLimit)
	defer cancel()
	pdf, status, code := s.gotenbergConvert(ctx, body, ext)
	if pdf == nil {
		if r.Context().Err() == nil {
			writeErr(w, status, code)
		}
		return
	}
	s.log.Info("office-to-pdf", "ext", ext, "bytes", len(body), "ms", time.Since(started).Milliseconds())
	w.Header().Set("Content-Type", "application/pdf")
	_, _ = w.Write(pdf)
}

func (s *server) gotenbergConvert(ctx context.Context, file []byte, ext string) ([]byte, int, string) {
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, _ := mw.CreateFormFile("files", "document."+ext)
	_, _ = part.Write(file)
	_ = mw.Close()

	req, err := http.NewRequestWithContext(ctx, "POST",
		s.cfg.gotenberg+"/forms/libreoffice/convert", &buf)
	if err != nil {
		return nil, http.StatusInternalServerError, "failed"
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		if errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, http.StatusGatewayTimeout, "timeout"
		}
		s.log.Error("gotenberg", "err", err)
		return nil, http.StatusServiceUnavailable, "unavailable"
	}
	defer res.Body.Close()
	out, err := io.ReadAll(io.LimitReader(res.Body, 200<<20))
	if err != nil {
		if errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, http.StatusGatewayTimeout, "timeout"
		}
		return nil, http.StatusBadGateway, "failed"
	}
	switch {
	case res.StatusCode == http.StatusOK:
		return out, 0, ""
	case res.StatusCode == http.StatusBadRequest:
		// corrupted, password-protected or not really that format
		return nil, http.StatusUnprocessableEntity, "unreadable"
	case res.StatusCode == http.StatusServiceUnavailable || res.StatusCode == http.StatusTooManyRequests:
		return nil, http.StatusServiceUnavailable, "busy"
	case res.StatusCode == http.StatusGatewayTimeout:
		return nil, http.StatusGatewayTimeout, "timeout"
	default:
		msg := out
		if len(msg) > 300 {
			msg = msg[:300]
		}
		s.log.Error("gotenberg", "status", res.StatusCode, "body", string(msg))
		return nil, http.StatusBadGateway, "failed"
	}
}
