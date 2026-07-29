# Known remaining work — updated 2026-07-29

**Done since this list was written:** items 1 (solutions single source of
truth), 2 (routes swallowing database errors), 3 (rate limiting),
4 (chat attachments expiring), 5 (server-side layout guards), 6 (the test
gaps: signup→confirm→dashboard journey, signed-in admin/developer coverage,
realtime delivery — see below), and 8 (public pages now render server-side).
Their entries below are kept, struck through, for the record.

**Performance (2026-07-29, measured with `frontend/scripts/perf-probe.mjs`):**
signed-in pages and APIs went from 227–276ms to 20–40ms median by verifying
the Supabase JWT locally (`lib/auth/verify-session.ts` — ES256 via JWKS,
HS256 via secret) instead of paying gotrue's ~100ms `GET /user` two to three
times per request (middleware + route guard + layout guard). gotrue is now
only called when a token is invalid or inside its final minute, which is
when a refresh may be needed. Trade-off documented in the module: local
verification cannot see revocation, so a signed-out token passes for up to
`jwt_expiry` (1h); role checks still always come from `profiles.role`.
Login stays ~200ms — that is bcrypt, working as intended. Database floors:
PostgREST ~6–9ms, `rate_limit_hit` RPC ~6ms.

Recorded rather than quietly left. Ordered by what I would do next.

## ~~1. Solutions: still two sources of truth (highest priority)~~ — DONE

The database is seeded with **73** solutions. The public pages still render
`frontend/lib/data/solutions.ts`, which has **6**. `lib/data/solutions.server.ts`
is written and working (the sitemap uses it), but the public listing and detail
pages have not been switched over.

**The two catalogues share zero slugs.** The seed uses `sales-pipeline-crm`;
the static file uses `ai-sales-pipeline`. So this is not a merge — it is a
decision about which catalogue is real. A third vocabulary exists in
`lib/services/scoring.service.ts` (10 slugs, matching neither).

The sitemap currently intersects the two and therefore lists only the 9 static
routes. That is deliberate: advertising all 73 while the detail page resolves 6
would publish ~67 URLs that 404.

Blockers to finishing the switch, none hard:
- `SolutionDetail` expects `pain_points` and `features`; the rebuilt schema
  drops both (no code read them, no seed row set them). Either render without
  them or add them back.
- `PRICING_LABELS` is keyed `starter|growth|enterprise`, but the seed uses
  `monthly|one_time|custom`. A lookup miss would crash the page, so the
  adapter needs a fallback.
- `app/(public)/solutions/page.tsx` is a client component that imports the
  catalogue at module scope; it needs splitting into a server page plus a
  client browser component.
- `[slug]/page.tsx` injects JSON-LD via `dangerouslySetInnerHTML` under a CSP
  that allows `unsafe-inline`. Static content makes that safe today; DB content
  edited in the admin console would make it stored XSS. Escape `<` and `>`
  before switching.

Also still wrong: `app/(public)/solutions/layout.tsx` claims "79 solutions" and
`app/(public)/roadmap/page.tsx` claims 73 in hardcoded copy. Both should be
computed with `countPublishedSolutions()`.

## ~~2. Routes that return `[]` with HTTP 200 on a database error~~ — DONE

55 query sites across 35 route files destructure only `data` and never inspect
`error`. An admin page then shows "no data" instead of an error, which is
precisely how schema drift stays invisible — it is why nobody noticed the
`page_events` table never existed. Each should be
`if (error) return NextResponse.json({ error: error.message }, { status: 500 })`.

Not done here because it is a 55-site mechanical sweep with real regression
risk, and the schema/code checker now covers the specific failure it was
hiding.

## ~~3. Rate limiting is still effectively off~~ — DONE

`lib/rate-limit.ts` falls back to a per-instance in-memory map when no Upstash
credentials are set, and fails **open** when the store throws. Only 9 of 69
routes call it at all; `/api/chat/upload` (10 MB writes) and every
`/api/admin/*` route are unlimited.

Recommended fix, given self-hosting: a `rate_limit_hit(key, limit, window)`
SQL function and a Postgres-backed limiter. Postgres is the only option that
works identically in the Edge runtime (where `middleware.ts` runs), in route
handlers, and in Node — a TCP Redis client cannot be used in middleware, which
is why the code reached for Upstash's REST client originally.

Also: every IP-keyed limit reads `x-forwarded-for` unconditionally, so a client
can forge a fresh identity per request. Gate that on a `TRUST_PROXY_HEADERS`
env var (already documented in `.env.example`, not yet consumed).

## ~~4. Chat attachments still store expiring URLs~~ — DONE

`app/api/chat/upload/route.ts` returns a 1-hour signed URL which is then
persisted verbatim into `media_url` and re-rendered forever, across five API
routes and four pages. There is no re-signing path anywhere, so **every
attachment 404s an hour after upload**. The storage policies are now correctly
scoped by owner prefix, so the remaining work is: store the path, sign on read,
and check the caller owns the prefix.

## ~~5. No server-side guards on protected layouts~~ — DONE

`app/{admin,developer,dashboard}/layout.tsx` still contain no auth logic. The
middleware matcher bypass is closed and the catch now fails closed for those
prefixes, so middleware is no longer trivially skippable — but it remains a
single point of failure for page-level access. API routes are individually
guarded, so this leaks UI structure rather than data.

## ~~6. Untested surfaces~~ — DONE (with two documented exceptions)

- ~~No Playwright specs exist~~ — the suite now has 31 specs running against
  the real stack: the original 21 (public surface, DB-backed catalogue,
  sitemap, anonymous rejection) plus the SSR/preloader raw-HTML specs, and —
  closed 2026-07-29 — the missing signed-in half:
  - `e2e/auth-journeys.spec.ts`: the full signup → Mailpit confirmation →
    `/auth/callback` code exchange → dashboard journey (local
    `enable_confirmations=true` now matches production posture); admin and
    developer sign in through the real UI and their consoles render without
    console/network errors; a signed-in client is redirected out of `/admin`
    and rejected by admin APIs (the authenticated-but-unauthorized case).
  - `e2e/realtime.spec.ts`: a `notifications` INSERT travels WAL → realtime
    server → RLS → websocket into a subscribed client filtered on a
    NON-primary-key column — the exact silent-failure mode the baseline's
    `REPLICA IDENTITY FULL` comment warns about.
- Still deliberate exceptions, not gaps by accident:
  - The RLS suite proves denial for 8 exploits; only the `profiles` recursion
    was demonstrated against the old schema. The rest are reasoned from the
    archived policy text.
  - Third-party integrations (Retell, Resend, Gemini, OpenRouter, Google
    Places) have valid keys verified by live probes but stay out of CI on
    purpose: they would bill per run, flake on provider hiccups, and test
    someone else's uptime.

## 7. Production is still down

Nothing in this work restores production. `inai-evn.vercel.app` is built
against the deleted Supabase project, and `inai.am` does not resolve at all —
check the registrar. Bringing it back needs a hosting decision for the
self-hosted stack, then updating the four GitHub Actions secrets and the Vercel
environment. The new post-deploy check in `deploy.yml` will fail the deploy if
the configured Supabase host does not resolve, so this cannot silently recur.

Until then (added 2026-07-29): a `preflight` job in `deploy.yml` skips the
deploy — with a visible notice, publishing nothing — when the secrets still
name the deleted `fcwoxiuluvhfxzassvvy.supabase.co` project or are unset.
Only that one tombstone host skips; any other non-resolving host still fails
the run, so the guard keeps its teeth for the real production host. Updating
the three Supabase secrets resumes deploys automatically.

Deploy-day checklist item, recorded 2026-07-29: **rotate `JWT_SECRET` on the
self-hosted stack before it faces the internet.** The value in
`frontend/.env.example` is the public demo secret every local CLI stack ships
with; an instance that keeps it accepts the well-known demo `service_role`
token — a full RLS bypass — until 2032. The CI secret scan deliberately
allowlists the demo tokens ONLY inside `frontend/.env.example`
(`.gitleaks.toml`), so the same tokens appearing in any deploy config will
fail CI.

## ~~8. The public site renders nothing server-side~~ — DONE

Found while writing the e2e specs: `ClientShell` only renders `children` after
its intro `Preloader` reports done, so every public page ships an empty shell
and fills it in on the client. There are literally zero `<a>` tags in the
served HTML for `/solutions`.

Search engines execute JavaScript, so this is not fatal, but for a marketing
site whose whole job is being found it is a real risk — and it makes any
HTML-level assertion (mine included, at first) measure the preloader instead of
the page. Worth gating the preloader on a first visit only, or rendering
children behind it rather than instead of it.

Fixed 2026-07-29 the second way: children render unconditionally and the
preloader is what its own comment always claimed — a fixed overlay whose
panels split to reveal the page beneath. `/solutions` now serves all 79
detail links in raw HTML. Returning visitors get zero overlay frames (a head
script stamps `<html data-preloader-done>` before paint; CSS hides the
overlay off it), and `<noscript>` hides the overlay plus restores
scroll-reveal elements so the site works without JavaScript.
`e2e/ssr-public-html.spec.ts` asserts all of this on the raw response body.
