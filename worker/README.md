# adwaty-worker

Go service for the tools that are too heavy for the browser. It does OCR (Tesseract 5 + `tessdata_best`) and background removal (IS-Net general-use on ONNX Runtime). Office conversion goes on the same queue next.

- **Internal only.** The Next.js app is its only client, through `/api/tools/*` with `WORKER_TOKEN`. Don't give it a public domain.
- **One queue for all heavy jobs.** `WORKER_CONCURRENCY` jobs run at a time and `WORKER_QUEUE` more may wait. Anything beyond that gets `503 busy` at once.
- **Nothing is stored.** Images go to Tesseract on stdin, and the text comes back on stdout. Background removal runs in memory and returns only a mask; the browser applies it to the original.
- **Background removal cost.** On 2 cores / 8 GB it takes about 1.5 s per image, about 0.8 GB resident and about 1.4 GB peak. The model loads in under a second after start. BiRefNet-lite was tested first, but its fixed 1024 px input needed more than 6 GB.

## API

| Method | Path                               | Body                       | Response                                     |
| ------ | ---------------------------------- | -------------------------- | -------------------------------------------- |
| GET    | `/health`                          |                            | `{ok, running, waiting, removeBg}`           |
| POST   | `/v1/ocr?lang=ara+eng&layout=auto` | JPEG or PNG, `Bearer` auth | `{text, ms}` or `{error}` (busy, too_big, …) |
| POST   | `/v1/remove-bg`                    | JPEG or PNG ≤ 2048 px      | greyscale PNG mask, same size, or `{error}`  |

- `lang` takes up to three of: `ara eng fra spa deu por tur ind`.
- `layout` is `auto` or `block`.

## Settings

| Variable                | Default          | Meaning                                                               |
| ----------------------- | ---------------- | --------------------------------------------------------------------- |
| `WORKER_TOKEN`          | —                | Required; the same value goes in the app's env                        |
| `WORKER_CONCURRENCY`    | 1                | Jobs at once (2-core VPS: keep 1 so the site has a core)              |
| `WORKER_QUEUE`          | 8                | Jobs allowed to wait                                                  |
| `WORKER_WAIT_SECONDS`   | 45               | Longest wait in the queue                                             |
| `WORKER_JOB_SECONDS`    | 40               | Longest single job                                                    |
| `WORKER_MAX_MB`         | 10               | Upload limit                                                          |
| `WORKER_MAX_MEGAPIXELS` | 40               | Pixel limit, checked before decoding                                  |
| `WORKER_THREADS`        | 2                | Threads per background-removal run                                    |
| `BG_MODEL`, `ORT_LIB`   | set in the image | Model and ONNX Runtime paths; unset → remove-bg answers `unavailable` |

Wait plus job time stays under Cloudflare's 100-second limit.

## Dokploy

1. **New Application.** Use this repo with build path `worker` and the `Dockerfile` in that folder. Give it no domain.
2. **Environment.** Set `WORKER_TOKEN` to a long random value, for example from `openssl rand -hex 32`.
3. **Advanced → Resources.** Set the memory limit to `2G` and the CPU limit to `1`.
4. **The app's environment.** Set `WORKER_URL=http://<worker service name>:8080` and the same `WORKER_TOKEN`.

## Local

```sh
cd worker && go test ./...
WORKER_TOKEN=dev go run .        # needs tesseract + traineddata installed
# app: WORKER_URL=http://localhost:8080 WORKER_TOKEN=dev npm run dev
```
