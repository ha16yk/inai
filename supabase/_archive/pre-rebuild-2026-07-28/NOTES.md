# Archived schema sources — 2026-07-28

These files are kept for history only. **Nothing here is applied to any
database.** The live schema is `supabase/migrations/*_baseline.sql`.

## Why they were archived rather than repaired

The hosted Supabase project these files described (`fcwoxiuluvhfxzassvvy`) was
deleted — its hostname returns NXDOMAIN and no dump or backup exists. The
history therefore describes a database that no longer exists, and its only two
uses (replaying onto that database, and reconciling against it) are both moot.

The tree also could not be replayed. Measured, not assumed — see
`docs/db/REPLAY_BEFORE.md`: a strict run aborts at file 12 of 51.

| File | Defect |
|---|---|
| `012_admin_tasks.sql` | Column literally named `column`, unquoted reserved keyword → 42601. Kills the file and cascades into 014. |
| `014_erp_crm.sql` | 42P01 — `ALTER TABLE admin_tasks` after 012 died. Also creates the 6 CRM/ERP tables that `017` drops three files later. |
| `017_cleanup.sql` | Drops `products`, `orders`, `order_items`, `crm_deals`, `crm_contacts`, `automation_workflows` — its header claims no routes use them, which was false at the time. |
| `026_solutions.sql` | 42P07 — index/trigger/policy names collide with `002`. Its `CREATE TABLE IF NOT EXISTS` is skipped, so 026's intended table shape never applied anywhere. |
| `031_app_errors_levels.sql` + `031_fixes.sql` | Duplicate migration number. Same version key = primary-key collision in `supabase_migrations.schema_migrations`. They also define `app_errors_level_idx` differently. |
| `038_fix_app_errors_rls.sql` | 42710 — recreates a policy name from `027`. Its three `DROP POLICY` statements name policies that never existed, so the `user_metadata.role` policies it was written to remove survived. |
| `001_profiles.sql`, `030_profiles_rls.sql` | Policies on `profiles` that `SELECT FROM profiles` → 42P17 infinite recursion. 82 `FROM profiles` subqueries across 124 policies inherited it. |
| `006_messaging.sql` + `018_notifications_trigger.sql` | `notifications.type` is NOT NULL with no default; the project-stage trigger inserts without it → 23502 on every project stage change. `040`'s fix is skipped by `IF NOT EXISTS`. |
| `016_security_fixes.sql` | Invoice guard trigger's column allowlist was never updated for the columns added by `035` and `043`, so clients could rewrite their own invoice totals and PDF links. |
| `020_developer_chat.sql` | `chat-media` bucket policies scope to "any authenticated user" with no owner prefix — every user could read and write every other user's attachments. Also an unrestricted client UPDATE on `support_messages` allowing chat-history forgery. |
| `019`, `027`, `038`, `044`, `046` | `WITH CHECK (true)` INSERT policies. `activity_log` is realtime-published, so forged rows pushed into other users' live feeds. |
| `017`, `018` | `increment_roadmap_vote()` and `mark_notifications_read(p_client_id)` — SECURITY DEFINER with no caller check, both callable with the anon key. |
| `022_profiles_columns.sql` | Re-adds nine columns already defined in `001`; `IF NOT EXISTS` makes it a silent no-op, so its intended shape never applied. |

## `frontend-supabase/`

A second, hand-run schema source that was pasted into the Studio SQL editor,
never part of the numbered chain, and in direct conflict with it:

- `migrations.sql` — defines `crm_deals`/`crm_contacts` with **different columns**
  than `014`, adds `erp_products`/`erp_orders` that no code ever referenced, and
  inserts fake demo seed data.
- `fix_missing_tables.sql` — references `auth.users` where `020`/`025`/`037`
  reference `profiles`.
- `assignments_migration.sql` — types `price_amd` as numeric where `035` uses INT,
  and drops `'cancelled'` from the invoice status check.
- `perf_indexes.sql` — indexes `solutions.status`, a column that never existed.
  The valid indexes from this file were salvaged into the baseline.
