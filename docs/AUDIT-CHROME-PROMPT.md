# InAI — full audit prompt for Claude in Chrome

Copy everything between the `═══` rules below into Claude in Chrome. It is self-contained:
credentials, the ordered test plan, expected results, the bugs it should NOT re-report, and the
guardrails. Reference companion (human-readable): the audit artifact, or `docs/db/REMAINING.md`.

Before you start, make sure the local stack + app are running:

```bash
cd /home/hayk/inai && npx supabase status        # stack up?
cd frontend && npm start                          # app on :3000 (production build)
node scripts/create-test-users.mjs                # (re)create the 3 test accounts
```

═══════════════════════════════════════════════════════════════════════════════

# ROLE

You are auditing **InAI**, an AI-solutions agency web app running locally at
**http://localhost:3000** against a self-hosted Supabase stack. Your job is a **full functional +
security audit**: drive the browser as a real user for every role and surface, confirm each behaves
as specified, and record any deviation as a finding. Be thorough and skeptical — "it didn't crash"
is not "it works".

# ENVIRONMENT

- **App:** http://localhost:3000  (production build)
- **Supabase Studio** (inspect the DB directly): http://localhost:54323
- **Mailpit** (catches confirmation / reset emails): http://localhost:54324
- **Accounts** — password for all three is `Test-1234!`
  - Admin: `admin@test.local`
  - Developer: `developer@test.local`
  - Client: `client@test.local`
- Default UI language is **Armenian**. To read English, set `localStorage.inai_lang='en'` in the
  console and reload, or use the navbar EN switch on a public page.

# HOW THE APP IS WIRED (so you know what "correct" looks like)

- Almost all data is **seeded by the admin**. Do the phases **in order** — the admin creates the
  solution, assignment, project and invoice that the client and developer then verify.
- Role comes from the database (`profiles.role`), never the JWT. Each role lands on its own console
  and is redirected out of the others.
- Realtime (websockets) delivers notifications, chat and task updates live — verify **delivery**,
  not just that a page loaded.
- Chat attachments must still load after an hour (paths are re-signed on read).

# ENVIRONMENT REALITY — do NOT report these as bugs

- **AI chat is exhausted.** OpenRouter/Gemini keys are set but out of quota, so the floating chat
  widget says "AI is temporarily unavailable" and the /discover quiz uses fallback text. Expected.
- **IP-keyed rate limits are inert locally** (no trusted proxy) — auth / leads / discover / assistant
  will never 429 no matter how hard you hit them. Only **user-keyed** limits fire (chat 10/min,
  upload 20/hr, delete-account 3/hr).
- **Retell voice is LIVE and bills per call** — exercise it **exactly once**, in Phase 7.
- **Hot book-demo leads send a real email via Resend** (not Mailpit). Don't spam the form.

# KNOWN ISSUES — already catalogued, do NOT re-file (confirm-in-passing is fine)

1. **Developer profile save demotes the account to `client`** (`/developer/profile`). Locks the user
   out of the portal; recovery needs SQL. Test LAST, on a throwaway.
2. **Delete-account is unreachable from the UI** (`/dashboard/profile`) — the modal sends no request
   body, so it 400s "Request body required". Account is never deleted.
3. **`/ref/<code>` returns HTTP 500** — sets a cookie in a Server Component render. Referral
   attribution never completes.
4. **/discover results:** every "View solution" link 404s (scoring engine uses 10 slugs that don't
   exist), and relevance shows as "1%" / "0.5%" (a 0–1 score printed with %).
5. **Admin↔developer chat attachments vanish** after the 3s poll (GET omits media columns). The
   client↔developer chat is fine.
6. **Hardcoded counts contradict the DB** (79 real): hero "34+", /solutions strip "6", every category
   chip "(1)", "All (12)"/"Բոլորը (73)".
7. **73 of 79 detail pages are empty inside** — only 6 have content (`ai-sales-pipeline`,
   `defect-detection-system`, `inventory-management-system`, `lead-to-crm-automation`,
   `real-time-business-dashboard`, `voice-ai-receptionist`). The rest show "0 Features".
8. **Catalogue never translates** (English in hy/ru despite DB translations); onboarding wizard,
   notification bell, task-status labels, timestamps, and admin Solutions/Developers pages are
   English-only.
9. **Developer "Send for Review" on a personal task reverts on reload** (status not whitelisted).
10. **Read receipts / developer unread badges never clear** (`read_at` never written).
11. **Admin "Proof → View"** opens a dead link (private bucket + public URL stored).
12. **Demo Type "vision"** always 400s on solution save (whitelist has `cv`).
13. **Some list pages turn a 500 into an empty "no data" state** — verify data-load failures in the
    **Network tab**, not just on the page.
14. **Lead forms swallow duplicate emails and the honeypot** (200 + no write) — a second submit
    "succeeding" proves nothing; check the `leads` table.
15. **Unconfirmed sign-in reads as "wrong password"**; server auth errors are raw English.
16. **Cross-tenant IDs return 500** (not 403/404) — no data leaks, status is just wrong.

A **new** finding is anything NOT on this list: a crash, a data leak across roles, a security gate
that lets the wrong role through, a broken core flow, a console/network error on a normal page, a
missing i18n key rendered as a dotted path (e.g. `dashboard.taskPage.badge`), or a UI that lies about
what happened.

# HOW TO REPORT

Keep a running findings table and present it at the end. For each finding:

| # | Severity | Surface / route | What you did | Expected | Actual | Console/Network evidence |

Severity = **critical** (data leak / auth bypass / data loss) · **high** (core flow broken) ·
**medium** (wrong behavior, workaround exists) · **low** (cosmetic / copy). Also give a one-paragraph
per-phase summary (what passed) so the report shows coverage, not just failures.

Take a screenshot at each phase boundary and on every finding.

═══════════════════════════════════════════════════════════════════════════════

# THE PLAN — do the phases in order

## Phase 0 · Setup & smoke
- Load localhost:3000, :54323 (Studio), :54324 (Mailpit) — all reachable.
- Home: first visit plays a ~3s intro overlay over a fully-rendered page; **reload** → content shows
  instantly, no overlay. During the intro the page must be non-interactive (can't click through).
- Confirm the catalogue is server-rendered: the page source of `/solutions` contains ~79
  `/solutions/<slug>` links.

## Phase 1 · Public site (anonymous — no writes yet)
- **Language:** navbar EN → RU → ՀՅ switches copy immediately and persists across reload; `<html lang>`
  changes. Scan pages for any literal dotted key like `nav.solutions` (a finding).
- **Catalogue:** search "crm" narrows the grid live; a category chip toggles; "Clear filters" resets;
  a nonsense query shows the empty state.
- **Detail pages:** open `/solutions/ai-sales-pipeline` (rich: pain points + "6 Features"); then a
  bare one like `/solutions/beauty-salon-crm` ("0 Features" — known). An unknown slug → custom 404.
- **Redirects:** `/pricing` → `/book-demo`; `/industries` → `/discover`.
- **Demos:** open `/categories/crm`, `/categories/erp`, `/categories/analytics`; on
  `/categories/computer_vision` (or `/solutions/defect-detection-system`) try the webcam demo — allow
  camera once, then reload and **deny** it (must show a clean "permission denied" state).
- **Discover quiz:** answer all 11 questions → results render 6 cards. Confirm the known "1%" scores
  and 404 "View solution" links; check nothing else breaks.
- **AI widget:** open the bottom-right FAB, send a message → "temporarily unavailable" (expected).
- **sitemap.xml** (88 entries) and **robots.txt** (disallows /admin/, /dashboard/) load.

## Phase 2 · Auth (creates one throwaway account)
- **Signup:** register a fresh email (e.g. `qa+<timestamp>@example.com`). The "check your inbox"
  screen echoes it. Open Mailpit, click the confirmation link **in this same browser** (PKCE needs
  the same profile) → lands on `/dashboard` showing the **OnboardingWizard**.
- **Wrong password** vs **unconfirmed sign-in** both show the identical "Invalid email or password."
- **Signed-in redirect:** while signed in, visit `/auth/signin` → bounces to your role home.
- **Deleted-account revocation:** sign in the throwaway; in Studio delete that user; back in the
  browser, navigate to `/dashboard` → you're kicked to `/auth/signin` and cookies are cleared.
- (Skip completing a password **reset** on the `@test.local` accounts — it changes their password.
  If you test reset, do it on a throwaway.)

## Phase 3 · Admin — seed the data  ·  sign in as admin@test.local
- **Publish a solution:** `/admin/solutions` → **+ New Solution**. Fill title (slug auto-fills), pick
  a category, add a short description, leave **Demo Type = none** (selecting "vision" 400s — known).
  **Save & Publish**. Then open a fresh incognito tab → the solution appears on `/solutions` and its
  detail page renders, and it's in `/sitemap.xml`. Back in admin, **Edit → Save as Draft** → the
  public detail page now 404s.
- **Assign to the client:** expand a solution → **+ Assign to Client** → pick `client@test.local`,
  billing monthly, a price, tick **auto-create project**, pick `developer@test.local` → Create.
  (Creates an assignment + project + two notifications.)
- **Invoice:** on that active assignment click **Invoice** (the alert overstates "sent to client" —
  no email actually sends). Confirm it lists in `/admin/billing` as **Sent**. Also create one
  manually via **+ New Invoice**, and one as **Draft** (the client must NOT see the draft flagged).
- **Move the project stage:** edit the project → set stage to **client_review** (this is what the
  client approves in Phase 4). Each real stage change fires exactly one client notification.
- **Leads:** `/admin/clients` — change a lead's status; note search matches **name only**.
- **Scraper:** `/admin/leads?tab=scraper` → Scan (key is set) → save one result as a lead.
- **User admin:** `/admin/track → Users` — create a user, ban then unban it, add a note. Try any
  action on your **own** account → must be blocked ("Cannot modify your own account").
- **Sweep the rest for console/network errors:** Analytics, Tokens, Track (open a second tab on the
  public site → it appears in "live now" within ~5s), Insights, Errors (POST a test error and watch
  it arrive live — or just confirm the page renders).

## Phase 4 · Client — consume the data  ·  sign in as client@test.local
- **Overview** now shows the assigned solution, the unpaid-invoice banner, and the project (before
  Phase 3 it was all empty — that transition is the test).
- **Approve/request changes:** `/dashboard/projects` — the client_review project shows the approval
  block. **Request Changes** with feedback (overwrites the subtitle) OR **Approve** (→ live + a
  notification appears in the bell within seconds).
- **Pay an invoice:** `/dashboard/billing` → **Pay Now** → copy the IBAN (button flips to "Copied!"),
  upload a PNG/PDF proof → invoice flips to **Under Review**.
- **Task thread:** `/dashboard/tasks` → open the admin-created task, send a message.
- **Chat + attachment:** `/dashboard/chat` — send text (appears instantly), attach a **PNG** (renders
  inline) and a **.txt**. Then try to break the upload guard: rename a non-image to `.png` and upload
  → must be rejected **415**. A >10MB file → **413**.
- **Notifications realtime:** keep `/dashboard` open; have admin (second browser/tab) create an
  invoice → the bell + CHAT badge increment **without a reload**.
- **Referrals:** `/dashboard/referrals` shows a `/ref/<code>` link (the target 500s — known).
- **Profile:** edit company/phone → Save → survives reload.

## Phase 5 · Developer — the other consumer  ·  sign in as developer@test.local
(Set `localStorage.inai_lang='en'` first — the portal defaults to Armenian.)
- **Empty → assigned:** after Phase 3 (+ a reload) the client appears in `/developer/clients` and the
  project on `/developer/projects`.
- **Client chat:** `/developer/chat/<clientId>` — reply to the client; presence dot + typing work
  when both pages are open; an attachment here **persists** after reload (unlike admin-chat).
- **Tasks:** `/developer/tasks` — create a personal task; Start→Review reverts on reload (known);
  mark one Done. Try the kanban drag. Create a client task (accepts Review).
- **Admin chat:** `/developer/admin-chat` — text with admin works; an attachment vanishes after the
  poll (known).
- **Projects:** expand a project — the task list is empty (nothing writes those rows — known).

## Phase 6 · Security & boundaries (the isolation pass)
Do this methodically — it's where real findings hide.
- **Page isolation:** signed out and as each role, visit `/admin`, `/developer`, `/dashboard`.
  Confirm the redirects: anon→/ (admin), anon→signin (dev/dash); client→dashboard everywhere else;
  developer→dashboard for /admin; admin→/admin for the others. The wrong-role sidebar must never flash.
- **API isolation** (use the console `fetch` or the Network tab):
  - As a **client**: `fetch('/api/admin/leads')` → 403; `fetch('/api/developer/tasks')` → 403.
  - Signed **out**: `/api/admin/leads` → 401, but `/api/developer/chat` and
    `/api/admin/users/<uuid>` → **403** (not 401).
  - As **admin**: `/api/developer/chat?clientId=<uuid>` → **403** (needs role exactly developer).
- **CSRF:** in a terminal, `curl -X POST localhost:3000/api/leads -d '{}'` → **403 "CSRF token
  missing"**. In-browser forms attach the token automatically and work.
- **Headers:** `curl -I localhost:3000/` (no HSTS on http) vs
  `curl -I -H 'x-forwarded-proto: https' localhost:3000/` (HSTS + upgrade-insecure-requests appear).
- **Scanner paths:** `/.env`, `/wp-admin`, `/.git/config`, `/x.php`, and a >2000-char query string →
  bodiless 404. `/api/admin/solutions/<uuid>.js` must NOT bypass the gate (still 401).
- **Role-source integrity:** as a client, run
  `await supabase.auth.updateUser({data:{role:'admin'}})` in the console (or just note the principle),
  then reload `/admin` → still bounced. Role can't be self-granted.
- **Rate limits (user-keyed only):** send 11 chat messages in a minute → the 11th 429s; a 21st upload
  in an hour → 429. (IP-keyed won't fire — known config.)

## Phase 7 · Destructive — LAST, throwaways only
- **Developer profile demotion:** create a throwaway developer (Studio: set a user's role to
  `developer`), sign in, save the profile → confirm you're locked out of `/developer`. Restore with
  SQL. (Confirms known issue #1 still reproduces.)
- **Delete-account:** confirm the UI path 400s (known #2). Optionally curl the real API with
  `{"confirm":"DELETE"}` on a throwaway → everything cascades.
- **Solution delete:** delete a throwaway solution that has an assignment → the assignment cascades.
- **Retell voice — ONCE:** `/categories/ai_agents` → voice mode → **Start Call** → grant mic (real
  billable call). Then test the **mic-denied** and **blocked-network** error states.
- **Cleanup:** in Studio, delete every throwaway user/solution you created. If any `@test.local`
  password changed, re-run `node frontend/scripts/create-test-users.mjs`.

═══════════════════════════════════════════════════════════════════════════════

# STOP CONDITIONS
- If a browser action fails 2–3 times, or a page won't load, **stop and report** — don't loop.
- Never run `npx supabase db reset` (wipes everything).
- Never trigger a native `confirm()`/`alert()` you can't dismiss — if a page has one (e.g. solution
  **Delete** uses `confirm()`), note it and move on rather than blocking the session.
- Do not start more than one Retell call.

# AT THE END
Present the findings table, a per-phase coverage summary, and a short verdict: is the app's core
loop (publish → assign → invoice → pay → approve, across all three roles) working end-to-end?
