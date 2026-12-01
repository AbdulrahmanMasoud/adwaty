#!/bin/bash
# Starts Adwaty locally on macOS: finds free ports (other projects may be
# running), starts Postgres + Redis in Docker, installs, migrates, runs dev.
# Double-click it in Finder, or: bash scripts/dev-mac.command
# Writes what it did to .dev-run.log (ports, steps, errors).

cd "$(dirname "$0")/.." || exit 1
LOG=.dev-run.log
: >"$LOG"
say() { echo "$*" | tee -a "$LOG"; }
fail() {
  say "✗ $*"
  echo
  read -r -p "اضغط Enter للخروج…" _
  exit 1
}

free_port() { # first port from $1 that nothing listens on
  local p=$1
  while lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1; do p=$((p + 1)); done
  echo "$p"
}

say "== Adwaty dev — $(date '+%Y-%m-%d %H:%M:%S')"
command -v node >/dev/null || fail "Node.js مش متثبت (محتاج 22+)"
command -v docker >/dev/null || fail "Docker مش متثبت (Docker Desktop)"
docker info >/dev/null 2>&1 || fail "Docker Desktop مش شغال: افتحه واستنى لحد ما يبقى Running، وشغّل السكربت تاني"
say "node $(node -v) · docker $(docker --version | awk '{print $3}' | tr -d ,)"

for p in 3000 5432 6379; do
  who=$(lsof -nP -iTCP:$p -sTCP:LISTEN 2>/dev/null | awk 'NR==2 {print $1" (pid "$2")"}')
  say "port $p: ${who:-free}"
done

# our own containers may already hold their ports from an earlier run
running=$(docker compose -p adwaty ps --status running -q 2>/dev/null | wc -l | tr -d ' ')
if [ "$running" -gt 0 ] && [ -f .dev-ports ]; then
  # shellcheck disable=SC1091
  . ./.dev-ports
  say "containers already running on PG $PG_PORT / Redis $REDIS_PORT"
else
  PG_PORT=$(free_port 5432)
  REDIS_PORT=$(free_port 6379)
fi
APP_PORT=$(free_port 3000)
printf 'PG_PORT=%s\nREDIS_PORT=%s\n' "$PG_PORT" "$REDIS_PORT" >.dev-ports
say "→ app :$APP_PORT · postgres :$PG_PORT · redis :$REDIS_PORT"
export PG_PORT REDIS_PORT

[ -f .env.local ] || cp .env.example .env.local
# point .env.local at the chosen ports
sed -i '' -E \
  -e "s#^NEXT_PUBLIC_SITE_URL=.*#NEXT_PUBLIC_SITE_URL=http://localhost:$APP_PORT#" \
  -e "s#^DATABASE_URL=.*#DATABASE_URL=postgres://adwaty:adwaty@localhost:$PG_PORT/adwaty?sslmode=disable#" \
  -e "s#^REDIS_URL=.*#REDIS_URL=redis://localhost:$REDIS_PORT#" \
  .env.local

say "== docker compose up"
docker compose -p adwaty up -d --wait 2>&1 | tee -a "$LOG" || fail "docker compose فشل"

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  say "== npm install"
  npm install --no-audit --no-fund 2>&1 | tail -5 | tee -a "$LOG" || fail "npm install فشل"
fi

say "== migrations"
npm run --silent db:migrate 2>&1 | tail -5 | tee -a "$LOG" || fail "migrations فشلت"

owners=$(docker compose -p adwaty exec -T postgres psql -U adwaty -tAc \
  "select count(*) from admin_users where role='owner' and not disabled" 2>/dev/null | tr -d '[:space:]')
if [ "${owners:-0}" = "0" ]; then
  say "== مفيش حساب أدمن لسه"
  read -r -p "إيميلك للوحة الأدمن (Enter للتخطي): " email
  [ -n "$email" ] && npm run --silent admin:user -- add "$email" 2>&1 | tee -a "$LOG"
fi

say "== ready → http://localhost:$APP_PORT  (admin: http://localhost:$APP_PORT/admin)"
echo "APP_URL=http://localhost:$APP_PORT" >>"$LOG"
npx next dev -p "$APP_PORT" 2>&1 | tee -a "$LOG"
