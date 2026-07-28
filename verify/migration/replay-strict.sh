#!/usr/bin/env bash
# Strict replay: stop at the first failing migration, the way a real
# `supabase db reset` / migration runner behaves.
#
# Exit 0  = the whole tree replays cleanly.
# Exit 1  = aborted; prints which file and how far it got.
#
# Usage: replay-strict.sh [migrations_dir]

set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

MIGRATIONS_DIR="${1:-supabase/migrations}"
IMAGE="postgres:15-alpine"
PORT=55433

CID=$(docker run -d --rm \
        -e POSTGRES_PASSWORD=postgres \
        -e POSTGRES_DB=inai_strict \
        -p ${PORT}:5432 "$IMAGE" \
        -c wal_level=logical)
trap 'docker rm -f "$CID" >/dev/null 2>&1' EXIT

URL="postgresql://postgres:postgres@127.0.0.1:${PORT}/inai_strict"
ready=0
for _ in $(seq 1 90); do
  if psql "$URL" -q -t -c 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" -eq 1 ] || { echo "FATAL: postgres unreachable" >&2; exit 98; }

psql "$URL" -v ON_ERROR_STOP=1 -q -f verify/migration/shim.sql >/dev/null 2>&1 \
  || { echo "FATAL: shim failed" >&2; exit 99; }

total=$(ls -1 "$MIGRATIONS_DIR"/*.sql 2>/dev/null | wc -l)
i=0
for f in $(ls -1 "$MIGRATIONS_DIR"/*.sql 2>/dev/null | sort); do
  i=$((i + 1))
  if ! psql "$URL" --single-transaction -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -q \
        -f "$f" >/dev/null 2>/tmp/strict_err.$$; then
    echo "ABORTED at file $i of $total: $(basename "$f")"
    grep -m1 'ERROR:' /tmp/strict_err.$$ | sed 's/^/    /'
    rm -f /tmp/strict_err.$$
    echo "applied cleanly: $((i - 1))/$total"
    exit 1
  fi
done
rm -f /tmp/strict_err.$$
echo "OK: $total/$total migrations applied cleanly"
exit 0
