# syntax=docker/dockerfile:1
# Production image for Dokploy. Build: docker build --build-arg NEXT_PUBLIC_SITE_URL=https://example.com .

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS build
WORKDIR /app
# NEXT_PUBLIC_* values are inlined at build time (canonical, sitemap, JSON-LD)
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN test -n "$NEXT_PUBLIC_SITE_URL" || (echo "NEXT_PUBLIC_SITE_URL build arg is required" && exit 1)
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# dbmate runs pending migrations on start (see docker-entrypoint.sh)
COPY --from=ghcr.io/amacneil/dbmate:2.38.2 /usr/local/bin/dbmate /usr/local/bin/dbmate
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node db/migrations ./db/migrations
COPY --chown=node:node docker-entrypoint.sh ./
# dashboard accounts: node scripts/admin-user.mjs add you@example.com
# (the app bundles its DB client, so the script gets its own copy; no deps)
COPY --chown=node:node scripts/admin-user.mjs ./scripts/admin-user.mjs
COPY --from=deps --chown=node:node /app/node_modules/postgres ./node_modules/postgres
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["./docker-entrypoint.sh"]
