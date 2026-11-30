# syntax=docker/dockerfile:1.7
# Gotenberg (MIT) with LibreOffice only, plus Arabic fonts so Word/Excel/
# PowerPoint files in Arabic don't fall back to boxes or a wrong face.
# Internal service: only the worker calls it (GOTENBERG_URL). No domain.
FROM gotenberg/gotenberg:8.30-libreoffice

USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      fonts-noto-core fonts-hosny-amiri fonts-kacst \
 && rm -rf /var/lib/apt/lists/* \
 && fc-cache -f
USER gotenberg

# One conversion at a time is the worker's job; here: a hard time limit,
# LibreOffice warm at start, and a restart every 10 files to free memory.
CMD ["gotenberg", "--api-timeout=45s", "--libreoffice-auto-start=true", "--libreoffice-restart-after=10", "--log-level=warn"]
