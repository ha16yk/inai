#!/usr/bin/env bash
# Adversarial RLS suite.
#
# Every case ATTEMPTS a real exploit as a real unprivileged user against the
# running local stack, and asserts it fails. Denials are confirmed by an
# independent service-role read wherever a write is involved — PostgREST
# answers a blocked UPDATE with `[]` and HTTP 200, so trusting the response
# body would let a broken policy look like a working one.
#
# Requires: npx supabase start && npx supabase db reset
# Exit 0 = every exploit was blocked.

set -uo pipefail
cd "$(dirname "$0")/../.." || exit 1

API="${SUPABASE_API_URL:-http://127.0.0.1:54321}"
DB="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
ANON="${SUPABASE_ANON_KEY:-$(grep -m1 '^NEXT_PUBLIC_SUPABASE_ANON_KEY=' frontend/.env.local 2>/dev/null | cut -d= -f2-)}"
ANON="${ANON%\"}"; ANON="${ANON#\"}"   # tolerate dotenv-style quoting
[ -n "$ANON" ] || { echo "FATAL: anon key is empty — export SUPABASE_ANON_KEY or create frontend/.env.local" >&2; exit 2; }
PASS="Sup3rSecret!23"
fails=0

jqf() { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)" 2>/dev/null; }

signup() { # $1 = label -> prints "<id> <token>"
  local email="rls-$1-$$-$(date +%s%N)@example.test"
  local r id tok
  r=$(curl -s -X POST "$API/auth/v1/signup" -H "apikey: $ANON" -H "Content-Type: application/json" \
        -d "{\"email\":\"$email\",\"password\":\"$PASS\",\"data\":{\"full_name\":\"$1\"}}")
  id=$(echo "$r" | jqf "((d.get('user') or d) or {}).get('id','')")
  # enable_confirmations=true (matching production) means signup returns no
  # session; confirm directly in the database, then log in for a real token.
  # psql stderr stays visible: a silent confirm failure would surface as a
  # confusing token failure two steps later.
  [ -n "$id" ] && psql "$DB" -qAtc "update auth.users set email_confirmed_at=now() where id='$id'" >/dev/null
  tok=$(curl -s -X POST "$API/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" \
        -d "{\"email\":\"$email\",\"password\":\"$PASS\"}" | jqf "d.get('access_token','')")
  echo "$id $tok"
}

check() { # $1 = description, $2 = "blocked" if the exploit failed as it should
  if [ "$2" = "blocked" ]; then
    printf '  BLOCKED  %s\n' "$1"
  else
    printf '  LEAKED   %s   <-- %s\n' "$1" "$2"
    fails=$((fails + 1))
  fi
}

# EVERY token is guarded: an empty token makes curl send an unauthenticated
# request, whose 401 is indistinguishable from "the policy blocked it" — a
# broken policy would score a vacuous BLOCKED.
read -r VID VTOK <<<"$(signup victim)"
read -r AID ATOK <<<"$(signup attacker)"
[ -n "$VID" ] && [ -n "$VTOK" ] && [ -n "$AID" ] && [ -n "$ATOK" ] || {
  echo "FATAL: could not create confirmed test users (needs gotrue signup + psql access to $DB)" >&2; exit 2; }

A=(-H "apikey: $ANON" -H "Authorization: Bearer $ATOK" -H "Content-Type: application/json")
V=(-H "apikey: $ANON" -H "Authorization: Bearer $VTOK" -H "Content-Type: application/json")

psql "$DB" -q -c "insert into invoices (client_id,total_amd,status,due_date) values ('$VID',500000,'sent',now()+interval '30 days')" >/dev/null 2>&1
psql "$DB" -q -c "insert into notifications (client_id,title,body) values ('$VID','victim only','x')" >/dev/null 2>&1

echo "== cross-user reads"
r=$(curl -s "${A[@]}" "$API/rest/v1/profiles?id=eq.$VID&select=id")
[ "$r" = "[]" ] && check "attacker reads victim's profile" blocked || check "attacker reads victim's profile" "$r"

echo "== privilege escalation"
curl -s -X PATCH "${A[@]}" "$API/rest/v1/profiles?id=eq.$AID" -d '{"role":"admin"}' >/dev/null
role=$(psql "$DB" -tAc "select role from profiles where id='$AID'")
[ "$role" = "client" ] && check "attacker self-promotes to admin" blocked || check "attacker self-promotes to admin" "role=$role"

echo "== forged writes for another user"
r=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${A[@]}" "$API/rest/v1/activity_log" -d "{\"client_id\":\"$VID\",\"action\":\"forged\"}")
[ "$r" != "201" ] && check "attacker forges an activity_log row" blocked || check "attacker forges an activity_log row" "HTTP $r"
r=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${A[@]}" "$API/rest/v1/notifications" -d "{\"client_id\":\"$VID\",\"title\":\"phish\",\"body\":\"x\"}")
[ "$r" != "201" ] && check "attacker plants a phishing notification" blocked || check "attacker plants a phishing notification" "HTTP $r"

echo "== self-service tampering"
curl -s -X PATCH "${V[@]}" "$API/rest/v1/invoices?client_id=eq.$VID" -d '{"total_amd":1}' >/dev/null
tot=$(psql "$DB" -tAc "select total_amd from invoices where client_id='$VID' limit 1")
[ "$tot" = "500000" ] && check "client rewrites their own invoice total" blocked || check "client rewrites their own invoice total" "total=$tot"

echo "== SECURITY DEFINER reachability"
# Count first: "no rows" and "zero-arg function" both print an empty args
# string, and a dropped function must not pass as a hardened one.
nfun=$(psql "$DB" -tAc "select count(*) from pg_proc where proname='mark_notifications_read'")
args=$(psql "$DB" -tAc "select pg_get_function_identity_arguments(oid) from pg_proc where proname='mark_notifications_read'")
[ "$nfun" = "1" ] && [ -z "$args" ] && check "mark_notifications_read takes another user's id" blocked || check "mark_notifications_read takes another user's id" "count=$nfun args=($args)"
curl -s -X POST "${A[@]}" "$API/rest/v1/rpc/mark_notifications_read" -d '{}' >/dev/null
still=$(psql "$DB" -tAc "select is_read from notifications where client_id='$VID' limit 1")
[ "$still" = "f" ] && check "attacker marks victim's notifications read" blocked || check "attacker marks victim's notifications read" "is_read=$still"

echo "== storage isolation"
r=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/storage/v1/object/chat-media/$VID/stolen.txt" \
      -H "apikey: $ANON" -H "Authorization: Bearer $ATOK" -H "Content-Type: text/plain" --data "x")
[ "$r" != "200" ] && check "attacker writes into victim's chat-media folder" blocked || check "attacker writes into victim's chat-media folder" "HTTP $r"

psql "$DB" -q -c "delete from auth.users where id in ('$VID','$AID')" >/dev/null 2>&1

echo
if [ "$fails" -eq 0 ]; then echo "OK: every exploit blocked."; else echo "FAIL: $fails exploit(s) succeeded."; fi
exit $(( fails > 0 ))
