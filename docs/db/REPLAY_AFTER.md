# Migration replay — AFTER the rebuild

Same harness as `REPLAY_BEFORE.md`. Nothing here is asserted; every line is the
output of a command whose exit code is the verdict.

| Check | Before | After |
|---|---|---|
| Strict replay (stops at first error) | **ABORTED at file 12 of 51** | **OK: 1/1 applied** |
| `supabase db reset` (real Supabase stack) | impossible — tree never replayed | **exit 0** |
| Seed loads | n/a | **73 solutions** |
| Re-apply on top of itself | aborts | **idempotent** |
| Tables with RLS disabled | unknown | **none** |
| SECURITY DEFINER functions without a pinned search_path | unknown | **none** |
| Inline recursive admin subqueries | 82 across 124 policies | **0** |

## The recursion fix, proven both ways

The same query, run as an authenticated user, against each schema:

```
OLD (archived 001_profiles.sql):
  ERROR:  42P17: infinite recursion detected in policy for relation "profiles"

NEW (baseline):
  visible_profiles
  ------------------
                 1
```

`public.is_admin()` is SECURITY DEFINER, so its inner lookup does not re-enter
the `profiles` policy that called it. Every admin policy in the schema now goes
through it; the old inline `EXISTS (SELECT 1 FROM profiles ...)` pattern appears
zero times.

## Live object counts

```
tables                 28
RLS policies           77
functions              15
indexes                135
triggers               24
storage buckets        chat-media (public=false), payment-proofs (public=false)
realtime published     app_errors, client_tasks, dev_messages, developer_tasks, notifications, projects, support_messages, task_messages
WITH CHECK(true)       leads.leads_public_insert, app_errors.app_errors_public_insert
```

The two remaining `WITH CHECK (true)` policies are deliberate and bounded by
column constraints: the public book-a-demo form writes `leads`, and
unauthenticated client-side error reports write `app_errors`. The other four
that existed before (`activity_log`, `analytics_events`, `feedback`,
`assistant_conversations`) are gone — each of those tables is written only by a
service-role route, and the service role bypasses RLS, so the correct fix was
to remove the policy rather than narrow it.

## Reproduce

```bash
npx supabase db reset                     # the authoritative gate
bash verify/migration/replay-strict.sh    # exit code is the verdict
bash verify/migration/replay-raw.sh       # per-file verdict table
```
