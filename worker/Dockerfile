# syntax=docker/dockerfile:1.7
# Heavy-tools worker (OCR, background removal). Internal service: deploy it in Dokploy on the same
# network as the app, without a public domain. See worker/README.md.

FROM golang:1.24-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY *.go ./
# cgo: onnxruntime_go loads libonnxruntime at runtime through its C API
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o /worker .

# ONNX Runtime 1.31.1 (MIT). Taken from the onnxruntime-node npm package,
# which ships the same official shared library; pinned by checksum.
FROM debian:bookworm-slim AS ort
ARG TARGETARCH
ADD --checksum=sha256:d7a3de2b1bba92614abc74af909cc0ba4f4dd5347735418794edeb58cfef2d22 \
  https://registry.npmjs.org/onnxruntime-node/-/onnxruntime-node-1.31.1.tgz /tmp/ort.tgz
RUN arch=$([ "$TARGETARCH" = "arm64" ] && echo arm64 || echo x64) \
 && tar -xzf /tmp/ort.tgz -C /tmp package/bin/napi-v6/linux/$arch/libonnxruntime.so.1 \
 && mv /tmp/package/bin/napi-v6/linux/$arch/libonnxruntime.so.1 /libonnxruntime.so

FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# tessdata_best 4.1.0 (Apache-2.0): about twice as slow as the packaged
# "fast" models but noticeably better on Arabic. Pinned by checksum.
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
ARG TESSDATA=https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/4.1.0
ADD --checksum=sha256:ab9d157d8e38ca00e7e39c7d5363a5239e053f5b0dbdb3167dde9d8124335896 $TESSDATA/ara.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba $TESSDATA/eng.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:907743d98915c91a3906dfbf6e48b97598346698fe53aaa797e1a064ffcac913 $TESSDATA/fra.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:e2c1ffdad8b30f26c45d4017a9183d3a7f9aa69e59918be4f88b126fac99ab2c $TESSDATA/spa.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:8407331d6aa0229dc927685c01a7938fc5a641d1a9524f74838cdac599f0d06e $TESSDATA/deu.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:711de9dbb8052067bd42f16b9119967f30bada80d57e2ef24f65d09f531adb04 $TESSDATA/por.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:e0c3338dc17503dc7d335a507c9ae01b2b46cfd07561171e1e1ac55d85e8e438 $TESSDATA/tur.traineddata $TESSDATA_PREFIX/
ADD --checksum=sha256:1f6596041ffb4cd5094e5f98764db43cfde04edb8f02b988f90ebc1353ac73b8 $TESSDATA/ind.traineddata $TESSDATA_PREFIX/
RUN chmod 644 $TESSDATA_PREFIX/*.traineddata

# IS-Net general-use (DIS, Apache-2.0), the ONNX export distributed by rembg
ADD --checksum=sha256:60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a \
  https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx /models/isnet-general-use.onnx
RUN chmod 644 /models/*.onnx
ENV BG_MODEL=/models/isnet-general-use.onnx ORT_LIB=/usr/local/lib/libonnxruntime.so

COPY --from=ort /libonnxruntime.so /usr/local/lib/libonnxruntime.so
COPY --from=build /worker /usr/local/bin/worker
USER nobody
ENV PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD ["worker", "healthcheck"]
ENTRYPOINT ["worker"]
