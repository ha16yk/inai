#!/usr/bin/env bash
# Per-file migration verdict against a throwaway postgres container.
#
# Never stops on error: each file runs in its own transaction, so a failing
# file leaves zero partial state and cannot poison the next file's verdict.
# Exit code is the number of files that aborted (0 = whole tree replays).
#
# Usage: replay-raw.sh [migrations_dir] [output.tsv]

set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

MIGRATIONS_DIR="${1:-supabase/migrations}"
OUT="${2:-verify/artifacts/verdict.tsv}"
IMAGE="postgres:15-alpine"
PORT=55432

mkdir -p "$(dirname "$OUT")"

echo "==> starting throwaway postgres ($IMAGE) on :$PORT"
CID=$(docker run -d --rm \
        -e POSTGRES_PASSWORD=postgres \
        -e POSTGRES_DB=inai_replay \
        -p ${PORT}:5432 "$IMAGE" \
        -c wal_level=logical)
trap 'docker rm -f "$CID" >/dev/null 2>&1' EXIT

URL="postgresql://postgres:postgres@127.0.0.1:${PORT}/inai_replay"

# postgres restarts itself during initdb, so "ready" inside the container is
# not enough — poll a real query over the published port until it answers.
ready=0
for _ in $(seq 1 90); do
  if psql "$URL" -q -t -c 'SELECT 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  echo "FATAL: postgres never became reachable on :$PORT" >&2
  docker logs "$CID" 2>&1 | tail -20 >&2
  exit 98
fi

echo "==> applying Supabase shim"
if ! psql "$URL" -v ON_ERROR_STOP=1 -q -f verify/migration/shim.sql; then
  echo "FATAL: shim failed to apply" >&2
  exit 99
fi

printf 'idx\tfile\tverdict\tsqlstate\tmessage\n' > "$OUT"

i=0; failed=0; first_fail=""
for f in $(ls -1 "$MIGRATIONS_DIR"/*.sql 2>/dev/null | sort); do
  i=$((i + 1))
  base=$(basename "$f")
  # Verdict is psql's EXIT CODE, not whether stderr is empty: IF NOT EXISTS /
  # IF EXISTS clauses legitimately emit NOTICEs to stderr on success.
  errfile=$(mktemp)
  psql "$URL" --single-transaction -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -q -f "$f" >/dev/null 2>"$errfile"
  rc=$?
  err=$(cat "$errfile"); rm -f "$errfile"
  if [ "$rc" -eq 0 ]; then
    printf '%d\t%s\tAPPLIED\t\t\n' "$i" "$base" >> "$OUT"
  else
    failed=$((failed + 1))
    [ -z "$first_fail" ] && first_fail="$i:$base"
    # With VERBOSITY=verbose psql prints "psql:file.sql:10: ERROR:  42601: message".
    # Parse the ERROR line ONLY — NOTICE lines also carry SQLSTATEs and would
    # otherwise be misreported as the cause.
    errline=$(printf '%s' "$err" | grep -m1 'ERROR:')
    state=$(printf '%s' "$errline" | sed -n 's/.*ERROR:  *\([0-9A-Z]\{5\}\):.*/\1/p')
    msg=$(printf '%s' "$errline" | sed 's/.*ERROR:  *//; s/^[0-9A-Z]\{5\}: *//' | tr -d '\t' | cut -c1-160)
    printf '%d\t%s\tABORTED\t%s\t%s\n' "$i" "$base" "${state:-?}" "${msg:-unparsed}" >> "$OUT"
  fi
done

echo
echo "==> verdict: $((i - failed))/$i applied, $failed aborted"
[ -n "$first_fail" ] && echo "==> first abort at file $first_fail"
echo "==> written to $OUT"
exit "$failed"
