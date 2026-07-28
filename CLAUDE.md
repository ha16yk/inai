# InAi

Armenian AI-solutions agency site and client platform: a public catalogue, a
client dashboard, a developer portal and an admin console.

## Layout

```
frontend/          Next.js 15, App Router, TypeScript, Tailwind. The whole app.
supabase/          config.toml, migrations/, seed.sql — the database.
verify/            Executable checks (migration replay, and more over time).
docs/              Reports and reference material.
```

There is no Python backend. A FastAPI service used to live in `backend/`; it
was retired on 2026-07-28 (see `docs/retired-backend/README.md`). Do not
reintroduce a second service without a specific reason.

## Running it

```bash
npx supabase start            # from the repo root — Postgres, Auth, Storage,
                              # Realtime, Studio (:54323), Mailpit (:54324)
cd frontend
cp .env.example .env.local    # already contains working local values
npm ci && npm run dev         # http://localhost:3000
```

```bash
npx supabase db reset         # replay migrations + seed. The dev loop.
cd frontend && npm run test   # vitest
npx tsc --noEmit && npm run lint && npm run build
bash verify/migration/replay-strict.sh   # does the schema actually build?
```

## Rules that exist because they were broken before

- **Roles come from `profiles.role` in the database. Never from
  `user_metadata`** — that is client-writable via `auth.updateUser()`, so
  trusting it means any user can make themselves an admin. Use
  `lib/auth/require-admin.ts` / `require-developer.ts` in API routes.
- **Middleware is not the only gate.** Protected pages must guard server-side
  too; a matcher bug once made every gate skippable by appending `.js` to the
  path.
- **Store storage paths, never signed URLs.** A signed URL persisted into a
  column expires and the attachment 404s forever.
- **The solutions catalogue lives in the database.** Never hardcode a count in
  page copy — it drifted to four different numbers across the site. Read it
  with `lib/data/solutions.server.ts`.
- **Never return `[]` with a 200 when a query errored.** Silent empties are how
  schema drift stays invisible.
- **i18n is `hy` / `en` / `ru`** (`hy` is Armenian; `am` is Amharic and was
  wrong). Add every key to all three dictionaries — `tests/i18n-parity.test.ts`
  enforces it, because a missing key renders as its own dotted path.
- **Any schema change is a new migration**, verified with `supabase db reset`.
  The previous tree was hand-edited in the Studio SQL editor and could not
  replay; the database it described was then deleted with no backup.
