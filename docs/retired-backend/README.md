# Retired FastAPI backend — reference copies

The Python backend was deleted on 2026-07-28. These files are kept as reference
only; nothing here runs.

## Why it was retired

- Of 26 endpoints across 9 routers, exactly **one** was ever called
  (`POST /api/leads/qualify/{id}`, fire-and-forget from the lead form).
- Six of the nine routers were structurally unreachable: Next.js owns
  `/api/admin`, `/api/billing`, `/api/chat`, `/api/clients`, `/api/leads` and
  `/api/projects`, and a `fallback` rewrite only fires for paths Next does *not*
  own.
- `main.py` started three infinite `while True` scheduler loops inside a
  function deployed to Vercel serverless, where they can never fire. There was
  no `vercel.json` and no ASGI entrypoint, so the backend deploy was a no-op.

## What was ported instead of deleted

| Was | Now |
|---|---|
| `qualification_agent.py` + `routes/leads.py` | `frontend/lib/services/qualification.service.ts`, invoked from `app/api/leads/route.ts` via `after()` |
| `project_manager.check_overdue_projects` | `frontend/app/api/cron/overdue-projects/route.ts` |
| `services/email_templates.py` | folded into `frontend/lib/email/templates.ts` + `lib/email/send.ts` |

## What was deliberately NOT ported

- **`billing_agent.py` (monthly invoice generation).** It cannot ever have
  worked: it reads `api_usage.cost_amd` and `api_usage.created_at` (the real
  columns are `total_cost` and `recorded_at`), inserts `invoices.subtotal_amd`
  (never existed), and omits the NOT NULL `total`. It also had zero test
  coverage. Porting a broken money path would carry the breakage forward
  silently — it needs re-specifying against the new schema first.
- **SMS lead follow-ups.** All three Twilio variables were unset in every
  environment file, and automated unsolicited SMS to leads is a compliance
  liability rather than a feature.

## Known bugs in this code, for anyone tempted to revive it

- `scheduler.py` calls `pg_try_advisory_lock` over PostgREST, which does not
  expose it — the call raises and the handler proceeds *without* the lock. Even
  if it resolved, PostgREST uses a different pooled connection per request and
  advisory locks are session-scoped, so the release would target an unrelated
  session.
- `routes/leads.py` does `asyncio.create_task(...)` then `del` on the only
  strong reference, so the task can be garbage-collected mid-flight.
- `matcher_agent.py` calls `json.loads` on raw LLM output with no guard.
- `lib/config.py` defaults all 19 settings to `""` and only *logs* when they are
  missing, so it boots with an empty JWT signing secret and keeps serving.
- `main.py::_client_ip` trusts `X-Real-IP`/`X-Forwarded-For` unconditionally,
  which is what the admin IP allowlist was keyed on.
