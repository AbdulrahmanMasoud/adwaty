#!/bin/sh
set -e
# Apply pending migrations before serving. Set SKIP_MIGRATIONS=1 to run them separately.
if [ -z "$SKIP_MIGRATIONS" ]; then
  dbmate --wait --wait-timeout 60s --no-dump-schema --migrations-dir ./db/migrations up
fi
exec node server.js
