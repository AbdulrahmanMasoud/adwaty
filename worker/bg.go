package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"math"
	"net/http"
	"os"
	"time"

	ort "github.com/yalue/onnxruntime_go"
)

// Segmenter runs IS-Net general-use (DIS, Apache-2.0) on ONNX Runtime and
// returns an alpha mask. The browser applies the mask to the full-size
// original, so only a small copy of the photo travels to the server.
//
// Measured on a 2-core / 8 GB box: ~1.4 s per image, ~700 MB resident,
// ~1.4 GB peak. BiRefNet-lite was tried first and needed over 6 GB at its
// fixed 1024 px input, so it doesn't fit this server.
type Segmenter struct {
	session *ort.DynamicAdvancedSession
	size    int
}

// IS-Net's preprocessing, as in rembg's dis session: mean-centred, std 1
var (
	bgMean = [3]float32{0.485, 0.456, 0.406}
	bgStd  = [3]float32{1, 1, 1}
)

// NewSegmenter loads the model once; it then stays in memory.
func NewSegmenter(lib, model string, threads int) (*Segmenter, error) {
	if _, err := os.Stat(model); err != nil {
		return nil, err
	}
	ort.SetSharedLibraryPath(lib)
	if !ort.IsInitialized() {
		if err := ort.InitializeEnvironment(); err != nil {
			return nil, fmt.Errorf("onnxruntime: %w", err)
		}
	}
	inputs, outputs, err := ort.GetInputOutputInfo(model)
	if err != nil {
		return nil, err
	}
	dims := inputs[0].Dimensions
	if len(inputs) != 1 || len(outputs) < 1 || len(dims) != 4 || dims[2] <= 0 || dims[2] != dims[3] {
		return nil, errors.New("unexpected model signature")
	}
	opts, err := ort.NewSessionOptions()
	if err != nil {
		return nil, err
	}
	defer opts.Destroy()
	if err := opts.SetIntraOpNumThreads(threads); err != nil {
		return nil, err
	}
	if err := opts.SetInterOpNumThreads(1); err != nil {
		return nil, err
	}
	// without the arena, memory goes back after each run instead of
	// staying at the peak (700 MB vs 1.9 GB resident)
	if err := opts.SetCpuMemArena(false); err != nil {
		return nil, err
	}
	s, err := ort.NewDynamicAdvancedSession(model,
		[]string{inputs[0].Name}, []string{outputs[0].Name}, opts)
	if err != nil {
		return nil, err
	}
	return &Segmenter{session: s, size: int(dims[2])}, nil
}

// toNRGBA gives direct access to the pixels whatever the decoded type.
func toNRGBA(img image.Image) *image.NRGBA {
	if n, ok := img.(*image.NRGBA); ok {
		return n
	}
	b := img.Bounds()
	n := image.NewNRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(n, n.Bounds(), img, b.Min, draw.Src)
	return n
}

// tensor scales the image to size×size (bilinear) and normalises it the way
// the model was trained, channels first.
func tensor(src *image.NRGBA, size int) []float32 {
	mean, std := bgMean, bgStd
	w, h := src.Rect.Dx(), src.Rect.Dy()
	out := make([]float32, 3*size*size)
	plane := size * size
	sx := float64(w) / float64(size)
	sy := float64(h) / float64(size)
	for y := 0; y < size; y++ {
		fy := (float64(y)+0.5)*sy - 0.5
		y0 := clamp(int(math.Floor(fy)), 0, h-1)
		y1 := clamp(y0+1, 0, h-1)
		wy := float32(fy - math.Floor(fy))
		if fy < 0 {
			wy = 0
		}
		for x := 0; x < size; x++ {
			fx := (float64(x)+0.5)*sx - 0.5
			x0 := clamp(int(math.Floor(fx)), 0, w-1)
			x1 := clamp(x0+1, 0, w-1)
			wx := float32(fx - math.Floor(fx))
			if fx < 0 {
				wx = 0
			}
			p00 := src.PixOffset(x0, y0)
			p01 := src.PixOffset(x1, y0)
			p10 := src.PixOffset(x0, y1)
			p11 := src.PixOffset(x1, y1)
			for c := 0; c < 3; c++ {
				top := float32(src.Pix[p00+c])*(1-wx) + float32(src.Pix[p01+c])*wx
				bot := float32(src.Pix[p10+c])*(1-wx) + float32(src.Pix[p11+c])*wx
				v := (top*(1-wy) + bot*wy) / 255
				out[c*plane+y*size+x] = (v - mean[c]) / std[c]
			}
		}
	}
	return out
}

// maskImage turns the model's output into a w×h 8-bit mask: stretched to
// the full 0–255 range (as rembg does), then scaled back (bilinear).
func maskImage(prob []float32, size, w, h int) *image.Gray {
	lo, hi := float32(math.Inf(1)), float32(math.Inf(-1))
	for _, p := range prob {
		lo, hi = min(lo, p), max(hi, p)
	}
	span := hi - lo
	if span < 1e-6 {
		span = 1
	}
	m := image.NewGray(image.Rect(0, 0, w, h))
	sx := float64(size) / float64(w)
	sy := float64(size) / float64(h)
	for y := 0; y < h; y++ {
		fy := math.Max(0, (float64(y)+0.5)*sy-0.5)
		y0 := min(int(fy), size-1)
		y1 := min(y0+1, size-1)
		wy := float32(fy - float64(y0))
		for x := 0; x < w; x++ {
			fx := math.Max(0, (float64(x)+0.5)*sx-0.5)
			x0 := min(int(fx), size-1)
			x1 := min(x0+1, size-1)
			wx := float32(fx - float64(x0))
			top := prob[y0*size+x0]*(1-wx) + prob[y0*size+x1]*wx
			bot := prob[y1*size+x0]*(1-wx) + prob[y1*size+x1]*wx
			v := ((top*(1-wy) + bot*wy) - lo) / span
			m.Pix[y*m.Stride+x] = uint8(math.Round(float64(clampF(v)) * 255))
		}
	}
	return m
}

func clamp(v, lo, hi int) int  { return max(lo, min(hi, v)) }
func clampF(v float32) float32 { return max(0, min(1, v)) }

// Mask runs the model on img and returns a mask the size of img. When ctx
// ends first, the run is terminated and ctx's error returned.
func (s *Segmenter) Mask(ctx context.Context, img image.Image) (*image.Gray, error) {
	src := toNRGBA(img)
	in, err := ort.NewTensor(ort.NewShape(1, 3, int64(s.size), int64(s.size)), tensor(src, s.size))
	if err != nil {
		return nil, err
	}
	defer in.Destroy()
	run, err := ort.NewRunOptions()
	if err != nil {
		return nil, err
	}
	defer run.Destroy()
	stop := context.AfterFunc(ctx, func() { _ = run.Terminate() })
	defer stop()
	outs := []ort.Value{nil} // let onnxruntime allocate the output
	if err := s.session.RunWithOptions([]ort.Value{in}, outs, run); err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, err
	}
	defer outs[0].Destroy()
	t, ok := outs[0].(*ort.Tensor[float32])
	if !ok {
		return nil, errors.New("unexpected output type")
	}
	data := t.GetData()
	if len(data) < s.size*s.size {
		return nil, errors.New("unexpected output size")
	}
	b := src.Rect
	return maskImage(data[:s.size*s.size], s.size, b.Dx(), b.Dy()), nil
}

func (s *server) removeBg(w http.ResponseWriter, r *http.Request) {
	seg := s.seg.Load()
	if seg == nil {
		writeErr(w, http.StatusServiceUnavailable, "unavailable")
		return
	}
	body, status, code := s.readImage(w, r)
	if body == nil {
		writeErr(w, status, code)
		return
	}
	img, _, err := image.Decode(bytes.NewReader(body))
	if err != nil {
		writeErr(w, http.StatusUnsupportedMediaType, "unsupported")
		return
	}
	// the mask is only as sharp as the model's input; a bigger upload
	// would just cost time
	if b := img.Bounds(); max(b.Dx(), b.Dy()) > 2*seg.size {
		writeErr(w, http.StatusRequestEntityTooLarge, "too_many_pixels")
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
	mask, err := seg.Mask(ctx, img)
	switch {
	case errors.Is(err, context.DeadlineExceeded):
		writeErr(w, http.StatusGatewayTimeout, "timeout")
		return
	case r.Context().Err() != nil:
		return
	}
	if err != nil {
		s.log.Error("remove-bg", "err", err)
		writeErr(w, http.StatusInternalServerError, "failed")
		return
	}
	s.log.Info("remove-bg", "bytes", len(body), "ms", time.Since(started).Milliseconds())
	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	if err := enc.Encode(&buf, mask); err != nil {
		writeErr(w, http.StatusInternalServerError, "failed")
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Header().Set("X-Process-Ms", fmt.Sprint(time.Since(started).Milliseconds()))
	_, _ = w.Write(buf.Bytes())
}

// acquire waits for a queue slot, answering "busy" itself when there is none.
func (s *server) acquire(w http.ResponseWriter, r *http.Request) (func(), bool) {
	ctx, cancel := context.WithTimeout(r.Context(), s.cfg.waitLimit)
	defer cancel()
	release, err := s.gate.Acquire(ctx)
	if err != nil {
		if r.Context().Err() == nil {
			writeErr(w, http.StatusServiceUnavailable, "busy")
		}
		return nil, false
	}
	return release, true
}
