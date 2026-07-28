#!/usr/bin/env bash
# Schema <-> code completeness check.
#
# Every table, RPC and storage bucket the frontend references must exist in the
# live local database. This is the check that would have caught the retired
# backend querying `api_usage.cost_amd`, a column that never existed — and it
# is what found `page_events` and `analytics_daily_overview` being queried
# while no migration ever created them.
#
# Exit 0 = every referenced object resolves.

set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

DB="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
SRC="frontend/app frontend/lib frontend/components"
missing=0

# A dynamic .from(variable) would silently escape this extractor, so fail loudly
# rather than reporting a false clean.
# (?<!Array) keeps JavaScript's Array.from({length:n}) out of the results.
dyn=$(grep -rhoP '(?<!Array)\.from\(\s*[^"'"'"')\s]' $SRC --include=*.ts --include=*.tsx 2>/dev/null | wc -l)
if [ "$dyn" -gt 0 ]; then
  echo "FAIL: $dyn dynamic .from(...) call site(s) — the extractor cannot verify these." >&2
  grep -rnP '(?<!Array)\.from\(\s*[^"'"'"')\s]' $SRC --include=*.ts --include=*.tsx | head -10 >&2
  exit 2
fi

echo "== tables"
for t in $(grep -rhoP '(?<!Array)\.from\(\s*"[a-zA-Z0-9_]+"' $SRC --include=*.ts --include=*.tsx \
            | grep -oE '"[a-zA-Z0-9_]+"' | tr -d '"' | sort -u); do
  exists=$(psql "$DB" -tAc "select 1 from information_schema.tables where table_schema='public' and table_name='$t'")
  if [ "$exists" != "1" ]; then
    # storage.from("bucket") shares the .from( shape; check buckets before failing.
    bucket=$(psql "$DB" -tAc "select 1 from storage.buckets where id='$t'")
    if [ "$bucket" != "1" ]; then
      echo "  MISSING TABLE   $t"
      grep -rn "from(\"$t\")" $SRC --include=*.ts --include=*.tsx | head -2 | sed 's/^/                  /'
      missing=$((missing + 1))
    fi
  fi
done

echo "== rpc functions"
for f in $(grep -rhoE '\.rpc\(\s*"[a-zA-Z0-9_]+"' $SRC --include=*.ts --include=*.tsx \
            | grep -oE '"[a-zA-Z0-9_]+"' | tr -d '"' | sort -u); do
  exists=$(psql "$DB" -tAc "select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='$f' limit 1")
  if [ "$exists" != "1" ]; then
    echo "  MISSING FUNCTION $f"
    grep -rn "rpc(\"$f\"" $SRC --include=*.ts --include=*.tsx | head -2 | sed 's/^/                  /'
    missing=$((missing + 1))
  fi
done

echo "== storage buckets"
for b in $(grep -rhoE 'storage\s*\.\s*from\(\s*"[a-zA-Z0-9_-]+"' $SRC --include=*.ts --include=*.tsx \
            | grep -oE '"[a-zA-Z0-9_-]+"' | tr -d '"' | sort -u); do
  exists=$(psql "$DB" -tAc "select 1 from storage.buckets where id='$b'")
  if [ "$exists" != "1" ]; then
    echo "  MISSING BUCKET   $b"
    missing=$((missing + 1))
  fi
done

echo
if [ "$missing" -eq 0 ]; then
  echo "OK: every referenced table, function and bucket exists."
else
  echo "FAIL: $missing referenced object(s) do not exist."
fi
exit $(( missing > 0 ))
