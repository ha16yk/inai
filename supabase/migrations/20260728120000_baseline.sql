-- =============================================================================
-- InAi — replayable baseline schema
-- =============================================================================
-- This single file replaces the 51-file migration tree archived at
--   supabase/_archive/pre-rebuild-2026-07-28/
-- which could no longer replay from zero (it aborted at file 12 of 51).
--
-- The archived tree is the record of *intent*; the frontend code under
-- frontend/{app,lib,components} is the record of *fact*. Where the two
-- disagree the code wins, because the code is what runs.
--
-- Layout:
--   SECTION A — extensions, roles, helper functions
--   SECTION B — tables (28, declared in FK-dependency order)
--   SECTION C — RLS policies
--   SECTION D — functions & triggers
--   SECTION E — storage buckets + object policies
--   SECTION F — realtime publication
--   SECTION G — indexes
--
-- Every statement is re-runnable: CREATE ... IF NOT EXISTS,
-- DROP POLICY IF EXISTS before CREATE POLICY, CREATE OR REPLACE FUNCTION.
-- The whole file is designed to apply inside the single transaction that the
-- Supabase CLI wraps around each migration.
-- =============================================================================


-- =============================================================================
-- SECTION A — extensions, roles, helper functions
-- =============================================================================

-- gen_random_uuid() is core since PG13; pgcrypto is requested anyway because
-- the archived tree assumed it and a future migration may want digest().
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- The helper predicates below read public.profiles, which is created in
-- SECTION B. Postgres validates LANGUAGE sql bodies at CREATE time, so the
-- forward reference would abort the file. Turning off body validation lets the
-- helpers be declared where they belong (before the policies that use them)
-- instead of being scattered after the tables.
SET check_function_bodies = off;


-- ── Role predicates ──────────────────────────────────────────────────────────
-- WHY SECURITY DEFINER: an RLS policy on `profiles` that inlines
--   EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
-- re-enters `profiles`, re-evaluates the same policy, and Postgres aborts with
-- 42P17 "infinite recursion detected in policy for relation profiles". That
-- exact pattern appeared 82 times across the 124 policies of the old tree and
-- is the single reason the schema could not be replayed. A SECURITY DEFINER
-- function runs as its owner (postgres), which bypasses RLS, so the cycle is
-- cut at the root instead of being worked around policy by policy.
--
-- WHY the pinned search_path: without it, a caller who can create objects in a
-- schema earlier on their search_path could shadow `profiles` and make
-- is_admin() return true for anyone.
--
-- WHY (SELECT auth.uid()) rather than auth.uid(): wrapping it in a scalar
-- subquery makes the planner treat it as an InitPlan — evaluated once per
-- statement instead of once per row. On a 50k-row scan that is the difference
-- between one GUC read and fifty thousand.

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_developer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'developer'
  );
$$;

-- True when the caller is the developer assigned to p_client.
CREATE OR REPLACE FUNCTION public.is_assigned_developer_of(p_client uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p_client IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = p_client
      AND p.assigned_developer_id = (SELECT auth.uid())
  );
$$;

-- The caller's own assigned developer, as an id.
-- WHY this exists: the "client may read their assigned developer's profile"
-- policy (was: 030_profiles_rls.sql) needs to look up the *caller's* row while
-- evaluating a policy on `profiles`. Inlining that lookup is the 42P17 cycle
-- again, so it has to come from a definer-rights function.
CREATE OR REPLACE FUNCTION public.my_assigned_developer_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT p.assigned_developer_id
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid());
$$;

-- Storage-path variant of is_assigned_developer_of().
-- WHY: storage object policies must test the first path segment, which is an
-- arbitrary client-supplied string. Casting it to uuid inside the policy would
-- raise 22P02 on any object whose folder is not a uuid, and AND is not
-- guaranteed to short-circuit, so the cast is done here behind a shape test.
CREATE OR REPLACE FUNCTION public.is_assigned_developer_of_folder(p_folder text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_folder IS NULL
     OR p_folder !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  THEN
    RETURN FALSE;
  END IF;
  RETURN public.is_assigned_developer_of(p_folder::uuid);
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin()                            FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_developer()                        FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_assigned_developer_of(uuid)        FROM PUBLIC;
REVOKE ALL ON FUNCTION public.my_assigned_developer_id()            FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_assigned_developer_of_folder(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_admin()                            TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_developer()                        TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_assigned_developer_of(uuid)        TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_assigned_developer_id()            TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_assigned_developer_of_folder(text) TO anon, authenticated, service_role;


-- ── updated_at stamper ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;


-- ── Generic column allowlist guard ───────────────────────────────────────────
-- Postgres has no column-level RLS: a row policy either lets an UPDATE through
-- or it does not, and it cannot say "you may change this column but not that
-- one". This trigger supplies the missing half. The allowlist arrives through
-- TG_ARGV so one function serves every table.
--
-- WHY SECURITY INVOKER (and not DEFINER): the whole point is to read
-- `current_user`, which under PostgREST is the role the request was switched
-- to — `anon`, `authenticated`, or `service_role`. A DEFINER function would
-- report the owner instead and the service-role escape hatch would never fire.
--
-- WHY 'updated_at' belongs in every allowlist: update_updated_at() may fire
-- before this trigger and stamp NEW.updated_at, so the guard would otherwise
-- reject a change the database itself just made.
CREATE OR REPLACE FUNCTION public.guard_allowed_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_key text;
BEGIN
  -- Server-side code holding the service role has already authorised itself.
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  v_old := to_jsonb(OLD);
  v_new := to_jsonb(NEW);

  FOR v_key IN SELECT jsonb_object_keys(v_new)
  LOOP
    IF (v_new -> v_key) IS DISTINCT FROM (v_old -> v_key)
       AND NOT (v_key = ANY (TG_ARGV))
    THEN
      RAISE EXCEPTION
        'Column "%" of %.% may not be modified by role %',
        v_key, TG_TABLE_SCHEMA, TG_TABLE_NAME, current_user
        USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;


-- =============================================================================
-- SECTION B — tables
-- =============================================================================
-- Declared in FK-dependency order. The one true cycle
-- (projects.assignment_id <-> solution_assignments.project_id) is broken by
-- adding the projects-side constraint after both tables exist.


-- ── profiles ─────────────────────────────────────────── was: 001, 020, 021, 022
CREATE TABLE IF NOT EXISTS public.profiles (
  id                    UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role                  TEXT NOT NULL DEFAULT 'client'
                          CHECK (role IN ('client', 'admin', 'developer')),
  full_name             TEXT NOT NULL DEFAULT '',
  company_name          TEXT,
  industry              TEXT,
  company_size          TEXT,
  current_tools         TEXT[],
  budget_range          TEXT,
  problems_description  TEXT,
  -- 'hy' is the ISO 639-1 code for Armenian. The old tree used 'am' (which is
  -- Amharic) and the public read path in lib/data/solutions.server.ts already
  -- moved to 'hy'; this baseline standardises on 'hy' everywhere.
  preferred_language    TEXT NOT NULL DEFAULT 'en'
                          CHECK (preferred_language IN ('en', 'hy', 'ru')),
  phone                 TEXT,
  referral_code         TEXT UNIQUE,
  referred_by           UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_developer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  banned_at             TIMESTAMPTZ,
  onboarding_complete   BOOLEAN NOT NULL DEFAULT FALSE,
  -- No migration ever created these two, yet app/api/discover/route.ts writes
  -- them and app/api/assistant/route.ts reads them. Without them the discover
  -- quiz silently fails to persist and the assistant loses its context.
  quiz_answers          JSONB NOT NULL DEFAULT '{}',
  quiz_completed_at     TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;


-- ── client_profiles ──────────────────────────────────────────── was: 041, 050
CREATE TABLE IF NOT EXISTS public.client_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- UNIQUE is load-bearing: components/onboarding/OnboardingWizard.tsx upserts
  -- with { onConflict: "client_id" } and would raise 42P10 without it.
  client_id       UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  company_name    TEXT,
  industry        TEXT,
  company_size    TEXT CHECK (company_size IS NULL
                              OR company_size IN ('1-10', '11-50', '51-200', '200+')),
  country         TEXT,
  city            TEXT,
  website         TEXT,
  goals           TEXT[] NOT NULL DEFAULT '{}',
  referral_source TEXT,
  onboarding_done BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.client_profiles ENABLE ROW LEVEL SECURITY;


-- ── user_tiers ───────────────────────────────────────────────────── was: 033
CREATE TABLE IF NOT EXISTS public.user_tiers (
  -- user_id must stay the PRIMARY KEY: app/api/admin/user-tiers/route.ts
  -- upserts without an onConflict target, so it relies on the PK to decide
  -- update-vs-insert. A surrogate id here would silently duplicate rows.
  user_id                 UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier                    TEXT NOT NULL DEFAULT 'free'
                            CHECK (tier IN ('free', 'standard', 'premium', 'admin')),
  custom_requests_per_min INT,
  custom_tokens_per_day   INT,
  custom_tokens_per_month INT,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by              UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);
ALTER TABLE public.user_tiers ENABLE ROW LEVEL SECURITY;


-- ── admin_user_notes ─────────────────────────────────────────────── was: 021
CREATE TABLE IF NOT EXISTS public.admin_user_notes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note       TEXT NOT NULL CHECK (char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.admin_user_notes ENABLE ROW LEVEL SECURITY;


-- ── solutions ────────────────────────────────────────── was: 002, 026, 049
-- Shape follows 002 (which is what supabase/seed.sql writes) with 026's slug
-- CHECK and widened pricing_tier. Columns the seed and the code both ignore
-- (pain_points_*, features_*, og_image_url, view_count) are gone: they had
-- zero readers and zero writers. setup_days stays because the seed sets it and
-- lib/data/solutions.server.ts selects it.
CREATE TABLE IF NOT EXISTS public.solutions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug              TEXT NOT NULL UNIQUE
                      CHECK (char_length(slug) <= 120 AND slug ~ '^[a-z0-9-]+$'),
  category          TEXT NOT NULL
                      CHECK (category IN ('crm', 'ai_agents', 'automations',
                                          'computer_vision', 'erp', 'analytics')),

  title_en          TEXT NOT NULL CHECK (char_length(title_en) <= 200),
  title_hy          TEXT NOT NULL DEFAULT '' CHECK (char_length(title_hy) <= 200),
  title_ru          TEXT NOT NULL DEFAULT '' CHECK (char_length(title_ru) <= 200),

  short_desc_en     TEXT NOT NULL CHECK (char_length(short_desc_en) <= 500),
  short_desc_hy     TEXT NOT NULL DEFAULT '',
  short_desc_ru     TEXT NOT NULL DEFAULT '',

  long_desc_en      TEXT,
  long_desc_hy      TEXT,
  long_desc_ru      TEXT,

  industries        TEXT[] NOT NULL DEFAULT '{}',
  complexity_rating INT NOT NULL DEFAULT 3 CHECK (complexity_rating BETWEEN 1 AND 5),
  roi_estimate      TEXT CHECK (char_length(roi_estimate) <= 100),

  -- Union of the two vocabularies that shipped: 002's monthly/one_time/custom
  -- (which is what all 73 seed rows use) and 026's starter/growth/enterprise.
  pricing_tier      TEXT CHECK (pricing_tier IN ('starter', 'growth', 'enterprise',
                                                 'monthly', 'one_time', 'custom')),
  pricing_from      INT CHECK (pricing_from IS NULL OR pricing_from > 0),
  setup_days        INT,
  demo_type         TEXT CHECK (demo_type IN ('voice', 'crm', 'cv',
                                              'automation', 'erp', 'analytics')),

  is_featured       BOOLEAN NOT NULL DEFAULT FALSE,
  -- Defaults to FALSE so a half-written row is never publicly visible; the
  -- seed sets it explicitly per row.
  is_published      BOOLEAN NOT NULL DEFAULT FALSE,

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.solutions ENABLE ROW LEVEL SECURITY;


-- ── leads ────────────────────────────────────── was: 007, 017, 028, 031_fixes
CREATE TABLE IF NOT EXISTS public.leads (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name             TEXT NOT NULL CHECK (char_length(full_name) <= 200),
  -- `name` is a plain writable duplicate of full_name, not a generated column:
  -- 017 made it GENERATED, which blocked every INSERT, and 028 undid that.
  name                  TEXT CHECK (char_length(name) <= 200),
  email                 TEXT NOT NULL CHECK (char_length(email) <= 320),
  company               TEXT CHECK (char_length(company) <= 200),
  phone                 TEXT CHECK (char_length(phone) <= 40),
  industry              TEXT,
  company_size          TEXT,
  budget_range          TEXT,
  problem_description   TEXT,
  current_tools         TEXT,
  message               TEXT,
  source                TEXT,
  follow_up_count       INT NOT NULL DEFAULT 0,

  -- Both vocabularies are accepted. 007 wrote the book-demo values; the
  -- discover quiz (app/(public)/discover/page.tsx) posts a completely
  -- different set, and app/api/discover/route.ts maps them straight onto these
  -- columns. Enforcing only 007's list would reject every discover submission
  -- — and for anonymous visitors the failure is swallowed by a bare .then().
  urgency               TEXT CHECK (urgency IS NULL OR urgency IN (
                            'immediate', '1_3_months', '3_6_months', 'exploring',
                            'asap', '3months', '6months', '12months')),
  ai_experience         TEXT CHECK (ai_experience IS NULL OR ai_experience IN (
                            'none', 'some', 'experienced',
                            'low', 'medium', 'high', 'expert')),

  preferred_solution_id UUID REFERENCES public.solutions(id) ON DELETE SET NULL,
  preferred_language    TEXT DEFAULT 'en',

  status                TEXT NOT NULL DEFAULT 'new'
                          CHECK (status IN ('new', 'contacted', 'qualified',
                                            'converted', 'rejected')),
  qualification_score   INT CHECK (qualification_score IS NULL
                                   OR qualification_score BETWEEN 1 AND 10),
  notes                 TEXT,
  converted_client_id   UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- Never created by any migration, but app/api/discover/route.ts filters and
  -- writes it to keep one lead row per signed-in visitor.
  user_id               UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;


-- ── projects ─────────────────────────────────────── was: 003, 017, 035, 049
CREATE TABLE IF NOT EXISTS public.projects (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id            UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  developer_id         UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  solution_id          UUID REFERENCES public.solutions(id) ON DELETE SET NULL,
  solution_name        TEXT NOT NULL,
  -- Legacy nullable alias kept because app/api/cron/overdue-projects/route.ts
  -- selects it. Nothing writes it.
  name                 TEXT,
  stage                TEXT NOT NULL DEFAULT 'development'
                         CHECK (stage IN ('development', 'testing',
                                          'client_review', 'live', 'maintenance')),
  stage_description    TEXT,
  stage_updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  estimated_completion DATE,
  deadline             DATE,
  is_approved          BOOLEAN,
  notes                TEXT,
  -- FK added after solution_assignments exists (mutual reference).
  assignment_id        UUID,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;


-- ── solution_assignments ─────────────────────────────────── was: 035, 045
-- The project_id foreign key MUST keep its Postgres-generated name
-- `solution_assignments_project_id_fkey`: three routes embed with
-- `projects!solution_assignments_project_id_fkey(...)`, which is a
-- constraint-name hint, and PostgREST returns 400 if the name does not exist.
-- Declaring it inline (rather than via a named ALTER TABLE) is what guarantees
-- that name.
CREATE TABLE IF NOT EXISTS public.solution_assignments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id       UUID NOT NULL REFERENCES public.solutions(id) ON DELETE CASCADE,
  client_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id        UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  billing_cycle     TEXT NOT NULL DEFAULT 'monthly'
                      CHECK (billing_cycle IN ('monthly', 'annual', 'one_time')),
  price_amd         INT NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'paused', 'cancelled')),
  start_date        DATE NOT NULL DEFAULT CURRENT_DATE,
  next_billing_date DATE,
  pinned            BOOLEAN NOT NULL DEFAULT FALSE,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.solution_assignments ENABLE ROW LEVEL SECURITY;

-- Close the cycle. Named explicitly to match what PostgREST would expect if a
-- future embed ever hints from the projects side.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'projects_assignment_id_fkey'
      AND conrelid = 'public.projects'::regclass
  ) THEN
    ALTER TABLE public.projects
      ADD CONSTRAINT projects_assignment_id_fkey
      FOREIGN KEY (assignment_id)
      REFERENCES public.solution_assignments(id) ON DELETE SET NULL;
  END IF;
END $$;


-- ── tasks ────────────────────────────────────────────────────────── was: 004
-- Admin/developer kanban tasks hanging off a client project. Read and updated
-- by app/api/developer/project-tasks/*; nothing in the app inserts here yet.
CREATE TABLE IF NOT EXISTS public.tasks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title       TEXT NOT NULL CHECK (char_length(title) <= 300),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 5000),
  status      TEXT NOT NULL DEFAULT 'todo'
                CHECK (status IN ('todo', 'in_progress', 'done')),
  priority    TEXT NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date    DATE,
  -- item shape: { id: uuid, text: string, done: boolean }
  checklist   JSONB NOT NULL DEFAULT '[]',
  position    INT NOT NULL DEFAULT 0,
  -- Selected by app/api/developer/project-tasks/route.ts; no migration ever
  -- created it, so the whole GET 400s without it.
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;


-- ── client_tasks ──────────────────────────────────────────── was: 015, 023
CREATE TABLE IF NOT EXISTS public.client_tasks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT NOT NULL CHECK (char_length(title) <= 300),
  description  TEXT CHECK (description IS NULL OR char_length(description) <= 3000),
  status       TEXT NOT NULL DEFAULT 'todo'
                 CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority     TEXT NOT NULL DEFAULT 'medium'
                 CHECK (priority IN ('low', 'medium', 'high')),
  client_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  developer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  lead_id      UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  due_date     DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.client_tasks ENABLE ROW LEVEL SECURITY;


-- ── task_messages ─────────────────────────────────────────── was: 015, 023
CREATE TABLE IF NOT EXISTS public.task_messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID NOT NULL REFERENCES public.client_tasks(id) ON DELETE CASCADE,
  sender_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- 'developer' is mandatory: app/api/developer/client-tasks/[id]/messages
  -- writes it. 015's two-value CHECK rejected every developer reply.
  sender_role TEXT NOT NULL CHECK (sender_role IN ('admin', 'client', 'developer')),
  content     TEXT NOT NULL CHECK (char_length(content) <= 4000),
  is_read     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.task_messages ENABLE ROW LEVEL SECURITY;


-- ── developer_tasks ──────────────────────────────────────────────── was: 024
CREATE TABLE IF NOT EXISTS public.developer_tasks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title        TEXT NOT NULL CHECK (char_length(title) <= 200),
  description  TEXT CHECK (description IS NULL OR char_length(description) <= 2000),
  status       TEXT NOT NULL DEFAULT 'todo'
                 CHECK (status IN ('todo', 'in_progress', 'done')),
  priority     TEXT NOT NULL DEFAULT 'medium'
                 CHECK (priority IN ('low', 'medium', 'high')),
  due_date     DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.developer_tasks ENABLE ROW LEVEL SECURITY;


-- ── invoices ─────────────────────────────────── was: 005, 016, 035, 043
-- Canonical columns only. 035 introduced total_amd/period_start/period_end/
-- pdf_url as replacements for total/billing_period_*/invoice_pdf_url but never
-- dropped the originals, so every insert had to write both halves and the two
-- could silently drift. The legacy half is gone here, along with the
-- maintenance_fee / api_usage_cost / third_party_cost / payment_method columns
-- that no code has read since the line_items JSONB replaced them.
CREATE TABLE IF NOT EXISTS public.invoices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id         UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id        UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  assignment_id     UUID REFERENCES public.solution_assignments(id) ON DELETE SET NULL,
  solution_name     TEXT,
  -- One CHECK, holding every value any route writes or filters on.
  status            TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'sent', 'pending_review',
                                        'paid', 'overdue', 'cancelled')),
  total_amd         INT NOT NULL DEFAULT 0,
  currency          TEXT NOT NULL DEFAULT 'AMD',
  -- line item shape: { description: string, amount: int, quantity: int }
  line_items        JSONB NOT NULL DEFAULT '[]',
  period_start      DATE,
  period_end        DATE,
  due_date          DATE,
  paid_at           TIMESTAMPTZ,
  pdf_url           TEXT,
  payment_proof_url TEXT,
  reminder_3_sent   BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_7_sent   BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_14_sent  BOOLEAN NOT NULL DEFAULT FALSE,
  last_reminder_at  TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.invoices IS
  'Billing invoices. status flow: draft -> sent -> pending_review -> paid | overdue | cancelled';


-- ── support_messages ───────────────────────────── was: 011, 020, 029
CREATE TABLE IF NOT EXISTS public.support_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  -- NULL for AI-agent messages, which have no human author.
  sender_id  UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  role       TEXT NOT NULL CHECK (role IN ('client', 'agent', 'developer')),
  -- Nullable since 029: a message may carry only an attachment.
  content    TEXT CHECK (content IS NULL OR char_length(content) <= 4000),
  media_url  TEXT CHECK (media_url IS NULL OR char_length(media_url) <= 1000),
  media_type TEXT CHECK (media_type IS NULL OR media_type IN ('image', 'file', 'video')),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  read_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;


-- ── dev_messages ──────────────────────────────────────────── was: 025, 029
CREATE TABLE IF NOT EXISTS public.dev_messages (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_role  TEXT NOT NULL CHECK (sender_role IN ('admin', 'developer')),
  content      TEXT CHECK (content IS NULL OR char_length(content) <= 4000),
  media_url    TEXT CHECK (media_url IS NULL OR char_length(media_url) <= 1000),
  media_type   TEXT CHECK (media_type IS NULL OR media_type IN ('image', 'file', 'video')),
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.dev_messages ENABLE ROW LEVEL SECURITY;


-- ── notifications ───────────────────────────────── was: 006, 018, 040, 049
-- One definition, merged. 006 created it with a NOT NULL `type`, 018 recreated
-- it without one, and 040 added `type` back with a DEFAULT. Whichever ran last
-- decided whether notify_project_stage_change() worked: with 006's column and
-- no default, every project stage change died on 23502 and took the whole
-- UPDATE with it. The DEFAULT is what makes that impossible.
CREATE TABLE IF NOT EXISTS public.notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL DEFAULT 'general'
               CHECK (type IN (
                 'general', 'invoice', 'solution', 'project', 'progress',
                 'stage_change', 'new_invoice', 'new_message', 'payment_due',
                 'file_uploaded', 'request_update', 'client_assigned')),
  title      TEXT NOT NULL CHECK (char_length(title) <= 200),
  body       TEXT CHECK (body IS NULL OR char_length(body) <= 1000),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;


-- ── activity_log ─────────────────────────────────────────────────── was: 046
-- `action` is interpolated prose written by API routes; deliberately no CHECK.
CREATE TABLE IF NOT EXISTS public.activity_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id    UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   UUID,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;


-- ── referrals ────────────────────────────────────────────────────── was: 008
CREATE TABLE IF NOT EXISTS public.referrals (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id        UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_email     TEXT NOT NULL,
  referred_client_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status             TEXT NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'signed_up', 'converted', 'rewarded')),
  reward_granted     BOOLEAN NOT NULL DEFAULT FALSE,
  -- Selected by app/dashboard/referrals/page.tsx and summed for the payout
  -- total. No migration created it, and because that page discards the error
  -- branch the missing column blanked the entire referral list, not just the
  -- amount.
  reward_amd         INT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;


-- ── discover_sessions ────────────────────────────────────────────── was: 036
CREATE TABLE IF NOT EXISTS public.discover_sessions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL for anonymous visitors taking the quiz before signing up.
  client_id          UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  quiz_answers       JSONB NOT NULL DEFAULT '{}',
  ai_recommendations JSONB NOT NULL DEFAULT '[]',
  session_summary    TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.discover_sessions ENABLE ROW LEVEL SECURITY;


-- ── discover_messages ────────────────────────────────────────────── was: 036
CREATE TABLE IF NOT EXISTS public.discover_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.discover_sessions(id) ON DELETE CASCADE,
  -- 'ai', not 'agent': this vocabulary is deliberately its own.
  role       TEXT NOT NULL CHECK (role IN ('client', 'ai')),
  content    TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.discover_messages ENABLE ROW LEVEL SECURITY;


-- ── discover_feedback ────────────────────────────────────────────── was: 036
CREATE TABLE IF NOT EXISTS public.discover_feedback (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id    UUID NOT NULL REFERENCES public.discover_sessions(id) ON DELETE CASCADE,
  solution_slug TEXT NOT NULL,
  action        TEXT NOT NULL CHECK (action IN ('view_solution', 'book_demo', 'dismiss')),
  rank_position INT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.discover_feedback ENABLE ROW LEVEL SECURITY;


-- ── discover_patterns ────────────────────────────────────── was: 036, 049
CREATE TABLE IF NOT EXISTS public.discover_patterns (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The recommendation engine deliberately probes with '' to widen a lookup,
  -- so these must be NOT NULL-with-empty-allowed, never NULL and never
  -- constrained to non-empty.
  industry        TEXT NOT NULL DEFAULT '',
  primary_pain    TEXT NOT NULL DEFAULT '',
  company_stage   TEXT NOT NULL DEFAULT '',
  -- shape: { [slug]: { views: int, bookings: int, score: 0..1 } }
  solution_scores JSONB NOT NULL DEFAULT '{}',
  sample_count    INT NOT NULL DEFAULT 0,
  confidence      DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  last_updated    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Required by lib/services/discover-learning.service.ts, which upserts with
  -- onConflict "industry,primary_pain,company_stage".
  UNIQUE (industry, primary_pain, company_stage)
);
ALTER TABLE public.discover_patterns ENABLE ROW LEVEL SECURITY;


-- ── assistant_conversations ──────────────────────────────── was: 037, 050
CREATE TABLE IF NOT EXISTS public.assistant_conversations (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  -- SHA-256 prefix, never a raw IP.
  ip_hash       TEXT,
  session_token TEXT,
  role          TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content       TEXT NOT NULL CHECK (char_length(content) <= 2500),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.assistant_conversations ENABLE ROW LEVEL SECURITY;


-- ── analytics_events ─────────────────────────────────────────────── was: 019
-- `event` is intentionally unconstrained beyond a length cap: the tracker
-- forwards arbitrary data-track attribute values from the DOM.
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id   TEXT NOT NULL,
  session_id   TEXT NOT NULL,
  user_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event        TEXT NOT NULL CHECK (char_length(event) <= 80),
  page         TEXT NOT NULL CHECK (char_length(page) <= 500),
  referrer     TEXT CHECK (referrer IS NULL OR char_length(referrer) <= 500),
  properties   JSONB NOT NULL DEFAULT '{}',
  device       TEXT CHECK (device IS NULL OR device IN ('mobile', 'tablet', 'desktop')),
  screen_w     INT,
  browser      TEXT CHECK (browser IS NULL OR char_length(browser) <= 80),
  country      TEXT CHECK (country IS NULL OR char_length(country) <= 2),
  utm_source   TEXT CHECK (utm_source IS NULL OR char_length(utm_source) <= 100),
  utm_medium   TEXT CHECK (utm_medium IS NULL OR char_length(utm_medium) <= 100),
  utm_campaign TEXT CHECK (utm_campaign IS NULL OR char_length(utm_campaign) <= 100),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;


-- ── app_errors ──────────────────────────────── was: 027, 031_levels, 031_fixes
CREATE TABLE IF NOT EXISTS public.app_errors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            TEXT NOT NULL DEFAULT 'frontend' CHECK (type IN ('frontend', 'backend')),
  level           TEXT NOT NULL DEFAULT 'error' CHECK (level IN ('info', 'warning', 'error')),
  message         TEXT NOT NULL CHECK (char_length(message) <= 2000),
  stack           TEXT CHECK (stack IS NULL OR char_length(stack) <= 5000),
  url             TEXT CHECK (url IS NULL OR char_length(url) <= 500),
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved        BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at     TIMESTAMPTZ,
  auto_resolved   BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_reason TEXT CHECK (resolved_reason IS NULL OR char_length(resolved_reason) <= 1000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.app_errors ENABLE ROW LEVEL SECURITY;


-- ── token_logs ───────────────────────────────────────────────────── was: 032
CREATE TABLE IF NOT EXISTS public.token_logs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  endpoint          TEXT NOT NULL,
  model             TEXT NOT NULL,
  prompt_tokens     INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  total_tokens      INT NOT NULL DEFAULT 0,
  cost_estimate_usd NUMERIC(12, 8) NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'success'
                      CHECK (status IN ('success', 'error', 'rate_limited')),
  -- 032 called this column `timestamp`. Two consumers already disagreed about
  -- the name (token-tracking.service.ts said `timestamp`, admin/analytics said
  -- `created_at`), so one of them was always broken and failing open — a user
  -- over their token budget looked like a user at zero. `created_at` is the
  -- name every other table uses, so that is the one that survives.
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.token_logs ENABLE ROW LEVEL SECURITY;


-- ── question_history ─────────────────────────────────────────────── was: 034
CREATE TABLE IF NOT EXISTS public.question_history (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_hash TEXT NOT NULL,
  topic         TEXT NOT NULL,
  served_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.question_history ENABLE ROW LEVEL SECURITY;


-- ── user_question_levels ─────────────────────────────────────────── was: 033
CREATE TABLE IF NOT EXISTS public.user_question_levels (
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  topic      TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'beginner'
               CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Composite PK, not a surrogate id: question.service.ts upserts without an
  -- onConflict target and depends on the PK to collapse repeat writes.
  PRIMARY KEY (user_id, topic)
);
ALTER TABLE public.user_question_levels ENABLE ROW LEVEL SECURITY;


-- ── Role grants ──────────────────────────────────────────────────────────────
-- Supabase normally hands these out through ALTER DEFAULT PRIVILEGES. Stating
-- them makes the baseline self-sufficient on a database where that bootstrap
-- has not run. Every table above has RLS on, so a grant is permission to be
-- *considered* by a policy, not permission to read.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public
  TO anon, authenticated, service_role;


-- =============================================================================
-- SECTION C — RLS policies
-- =============================================================================
-- Rules applied throughout:
--   * admin checks always go through public.is_admin(); no policy inlines a
--     SELECT against profiles;
--   * auth.uid() is always wrapped as (SELECT auth.uid());
--   * every FOR ALL policy carries an explicit WITH CHECK. Several old FOR ALL
--     policies had only USING, and Postgres then falls back to USING for the
--     read side but permits the INSERT unconditionally;
--   * a table whose only writer is a service-role route gets no INSERT policy
--     at all. service_role bypasses RLS, so `WITH CHECK (true)` bought nothing
--     and handed every authenticated user a write channel.


-- ── profiles ─────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles
  FOR SELECT
  USING (id = (SELECT auth.uid()) OR public.is_admin());

-- Developers see the profiles of the clients assigned to them.
DROP POLICY IF EXISTS profiles_developer_read_assigned ON public.profiles;
CREATE POLICY profiles_developer_read_assigned ON public.profiles
  FOR SELECT
  USING (assigned_developer_id = (SELECT auth.uid()));

-- ...and clients see the profile of their own developer, otherwise the chat
-- header renders an empty contact (was: 030_profiles_rls.sql).
DROP POLICY IF EXISTS profiles_client_read_assigned_developer ON public.profiles;
CREATE POLICY profiles_client_read_assigned_developer ON public.profiles
  FOR SELECT
  USING (id = public.my_assigned_developer_id());

-- The WITH CHECK stops self-promotion to admin; guard_profile_self_update()
-- additionally stops *changing* role at all, since a CHECK only inspects the
-- final value and would happily let developer -> client through.
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()) AND role IN ('client', 'developer'));

DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── client_profiles ──────────────────────────────────────────────────────────
DROP POLICY IF EXISTS client_profiles_own_select ON public.client_profiles;
CREATE POLICY client_profiles_own_select ON public.client_profiles
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

-- 050 replaced a FOR ALL policy with UPDATE-only and left no INSERT path, but
-- the onboarding wizard upserts straight from the browser: with no row yet the
-- upsert is an INSERT and it started failing silently. Both halves are needed.
DROP POLICY IF EXISTS client_profiles_own_insert ON public.client_profiles;
CREATE POLICY client_profiles_own_insert ON public.client_profiles
  FOR INSERT
  WITH CHECK (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS client_profiles_own_update ON public.client_profiles;
CREATE POLICY client_profiles_own_update ON public.client_profiles
  FOR UPDATE
  USING (client_id = (SELECT auth.uid()))
  WITH CHECK (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS client_profiles_admin_all ON public.client_profiles;
CREATE POLICY client_profiles_admin_all ON public.client_profiles
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── user_tiers ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS user_tiers_self_read ON public.user_tiers;
CREATE POLICY user_tiers_self_read ON public.user_tiers
  FOR SELECT
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_tiers_admin_all ON public.user_tiers;
CREATE POLICY user_tiers_admin_all ON public.user_tiers
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── admin_user_notes ─────────────────────────────────────────────────────────
DROP POLICY IF EXISTS admin_user_notes_admin_all ON public.admin_user_notes;
CREATE POLICY admin_user_notes_admin_all ON public.admin_user_notes
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── solutions ────────────────────────────────────────────────────────────────
-- 026 keyed the admin check off JWT claims, which lag behind profiles.role: a
-- demoted admin kept writing until their token expired. profiles.role is the
-- only source of truth (was: 049_security_hardening.sql).
DROP POLICY IF EXISTS solutions_public_read ON public.solutions;
CREATE POLICY solutions_public_read ON public.solutions
  FOR SELECT
  USING (is_published = TRUE OR public.is_admin());

DROP POLICY IF EXISTS solutions_admin_all ON public.solutions;
CREATE POLICY solutions_admin_all ON public.solutions
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── leads ────────────────────────────────────────────────────────────────────
-- The public book-demo form is the one anonymous write path in the app. The
-- column CHECKs (length caps, status/urgency/ai_experience vocabularies) are
-- what bound it.
DROP POLICY IF EXISTS leads_public_insert ON public.leads;
CREATE POLICY leads_public_insert ON public.leads
  FOR INSERT
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS leads_admin_all ON public.leads;
CREATE POLICY leads_admin_all ON public.leads
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── referrals ────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS referrals_own_select ON public.referrals;
CREATE POLICY referrals_own_select ON public.referrals
  FOR SELECT
  USING (referrer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS referrals_own_insert ON public.referrals;
CREATE POLICY referrals_own_insert ON public.referrals
  FOR INSERT
  WITH CHECK (referrer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS referrals_admin_all ON public.referrals;
CREATE POLICY referrals_admin_all ON public.referrals
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── projects ─────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS projects_client_select ON public.projects;
CREATE POLICY projects_client_select ON public.projects
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS projects_developer_select ON public.projects;
CREATE POLICY projects_developer_select ON public.projects
  FOR SELECT
  USING (developer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS projects_admin_all ON public.projects;
CREATE POLICY projects_admin_all ON public.projects
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Client approval gate. The row policy narrows *which* rows; guard_project_update()
-- narrows which columns.
DROP POLICY IF EXISTS projects_client_approve ON public.projects;
CREATE POLICY projects_client_approve ON public.projects
  FOR UPDATE
  USING (client_id = (SELECT auth.uid()) AND stage = 'client_review')
  WITH CHECK (client_id = (SELECT auth.uid()) AND is_approved IS NOT NULL);

DROP POLICY IF EXISTS projects_developer_update ON public.projects;
CREATE POLICY projects_developer_update ON public.projects
  FOR UPDATE
  USING (developer_id = (SELECT auth.uid()))
  WITH CHECK (developer_id = (SELECT auth.uid()));


-- ── solution_assignments ─────────────────────────────────────────────────────
DROP POLICY IF EXISTS solution_assignments_client_select ON public.solution_assignments;
CREATE POLICY solution_assignments_client_select ON public.solution_assignments
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS solution_assignments_admin_all ON public.solution_assignments;
CREATE POLICY solution_assignments_admin_all ON public.solution_assignments
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── tasks ────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS tasks_admin_all ON public.tasks;
CREATE POLICY tasks_admin_all ON public.tasks
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS tasks_client_select ON public.tasks;
CREATE POLICY tasks_client_select ON public.tasks
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = tasks.project_id AND p.client_id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS tasks_developer_select ON public.tasks;
CREATE POLICY tasks_developer_select ON public.tasks
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = tasks.project_id AND p.developer_id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS tasks_developer_update ON public.tasks;
CREATE POLICY tasks_developer_update ON public.tasks
  FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = tasks.project_id AND p.developer_id = (SELECT auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = tasks.project_id AND p.developer_id = (SELECT auth.uid())
  ));


-- ── client_tasks ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS client_tasks_admin_all ON public.client_tasks;
CREATE POLICY client_tasks_admin_all ON public.client_tasks
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS client_tasks_client_select ON public.client_tasks;
CREATE POLICY client_tasks_client_select ON public.client_tasks
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS client_tasks_developer_select ON public.client_tasks;
CREATE POLICY client_tasks_developer_select ON public.client_tasks
  FOR SELECT
  USING (developer_id = (SELECT auth.uid()));

-- Column scope for this one is set by the guard trigger: status only.
DROP POLICY IF EXISTS client_tasks_developer_update ON public.client_tasks;
CREATE POLICY client_tasks_developer_update ON public.client_tasks
  FOR UPDATE
  USING (developer_id = (SELECT auth.uid()))
  WITH CHECK (developer_id = (SELECT auth.uid()));


-- ── task_messages ────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS task_messages_admin_all ON public.task_messages;
CREATE POLICY task_messages_admin_all ON public.task_messages
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS task_messages_client_select ON public.task_messages;
CREATE POLICY task_messages_client_select ON public.task_messages
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.client_tasks t
    WHERE t.id = task_messages.task_id AND t.client_id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS task_messages_client_insert ON public.task_messages;
CREATE POLICY task_messages_client_insert ON public.task_messages
  FOR INSERT
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND sender_role = 'client'
    AND EXISTS (
      SELECT 1 FROM public.client_tasks t
      WHERE t.id = task_messages.task_id AND t.client_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS task_messages_developer_select ON public.task_messages;
CREATE POLICY task_messages_developer_select ON public.task_messages
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.client_tasks t
    WHERE t.id = task_messages.task_id AND t.developer_id = (SELECT auth.uid())
  ));

DROP POLICY IF EXISTS task_messages_developer_insert ON public.task_messages;
CREATE POLICY task_messages_developer_insert ON public.task_messages
  FOR INSERT
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND sender_role = 'developer'
    AND EXISTS (
      SELECT 1 FROM public.client_tasks t
      WHERE t.id = task_messages.task_id AND t.developer_id = (SELECT auth.uid())
    )
  );


-- ── developer_tasks ──────────────────────────────────────────────────────────
DROP POLICY IF EXISTS developer_tasks_admin_all ON public.developer_tasks;
CREATE POLICY developer_tasks_admin_all ON public.developer_tasks
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS developer_tasks_owner_select ON public.developer_tasks;
CREATE POLICY developer_tasks_owner_select ON public.developer_tasks
  FOR SELECT
  USING (developer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS developer_tasks_owner_insert ON public.developer_tasks;
CREATE POLICY developer_tasks_owner_insert ON public.developer_tasks
  FOR INSERT
  WITH CHECK (developer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS developer_tasks_owner_update ON public.developer_tasks;
CREATE POLICY developer_tasks_owner_update ON public.developer_tasks
  FOR UPDATE
  USING (developer_id = (SELECT auth.uid()))
  WITH CHECK (developer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS developer_tasks_owner_delete ON public.developer_tasks;
CREATE POLICY developer_tasks_owner_delete ON public.developer_tasks
  FOR DELETE
  USING (developer_id = (SELECT auth.uid()));


-- ── invoices ─────────────────────────────────────────────────────────────────
-- Deliberately NO client UPDATE policy. 005 gave clients a
-- USING/WITH CHECK (client_id = auth.uid()) update so they could attach a
-- payment proof, which also let them set status='paid' and rewrite total; 013
-- and 016 then bolted on a trigger to take back the columns the policy had
-- given away. Payment proof now goes through
-- app/api/billing/invoices/[id]/proof/route.ts, which verifies ownership and
-- writes with the service role. With no policy there is nothing left to bypass.
DROP POLICY IF EXISTS invoices_client_select ON public.invoices;
CREATE POLICY invoices_client_select ON public.invoices
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS invoices_admin_all ON public.invoices;
CREATE POLICY invoices_admin_all ON public.invoices
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── support_messages ─────────────────────────────────────────────────────────
DROP POLICY IF EXISTS support_messages_client_select ON public.support_messages;
CREATE POLICY support_messages_client_select ON public.support_messages
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS support_messages_client_insert ON public.support_messages;
CREATE POLICY support_messages_client_insert ON public.support_messages
  FOR INSERT
  WITH CHECK (client_id = (SELECT auth.uid()) AND role = 'client');

-- The browser marks incoming messages read. The row scope is the client's own
-- thread; the column scope (read_at only) comes from the guard trigger, so a
-- client cannot rewrite the developer's content in their own thread.
DROP POLICY IF EXISTS support_messages_client_update ON public.support_messages;
CREATE POLICY support_messages_client_update ON public.support_messages
  FOR UPDATE
  USING (client_id = (SELECT auth.uid()))
  WITH CHECK (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS support_messages_developer_select ON public.support_messages;
CREATE POLICY support_messages_developer_select ON public.support_messages
  FOR SELECT
  USING (public.is_assigned_developer_of(client_id));

DROP POLICY IF EXISTS support_messages_developer_insert ON public.support_messages;
CREATE POLICY support_messages_developer_insert ON public.support_messages
  FOR INSERT
  WITH CHECK (
    role = 'developer'
    AND sender_id = (SELECT auth.uid())
    AND public.is_assigned_developer_of(client_id)
  );

DROP POLICY IF EXISTS support_messages_admin_all ON public.support_messages;
CREATE POLICY support_messages_admin_all ON public.support_messages
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── dev_messages ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS dev_messages_admin_all ON public.dev_messages;
CREATE POLICY dev_messages_admin_all ON public.dev_messages
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS dev_messages_owner_select ON public.dev_messages;
CREATE POLICY dev_messages_owner_select ON public.dev_messages
  FOR SELECT
  USING (developer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS dev_messages_owner_insert ON public.dev_messages;
CREATE POLICY dev_messages_owner_insert ON public.dev_messages
  FOR INSERT
  WITH CHECK (
    developer_id = (SELECT auth.uid())
    AND sender_id = (SELECT auth.uid())
    AND sender_role = 'developer'
  );

DROP POLICY IF EXISTS dev_messages_owner_update ON public.dev_messages;
CREATE POLICY dev_messages_owner_update ON public.dev_messages
  FOR UPDATE
  USING (developer_id = (SELECT auth.uid()))
  WITH CHECK (developer_id = (SELECT auth.uid()));


-- ── notifications ────────────────────────────────────────────────────────────
-- 040's `notifications_service_insert WITH CHECK (true)` let any authenticated
-- user write a notification, with an arbitrary title and action_url, into any
-- other user's bell — a ready-made phishing channel. Service-role writers were
-- bypassing RLS the whole time, so the policy only ever served the attacker.
DROP POLICY IF EXISTS notifications_client_select ON public.notifications;
CREATE POLICY notifications_client_select ON public.notifications
  FOR SELECT
  USING (client_id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS notifications_client_update ON public.notifications;
CREATE POLICY notifications_client_update ON public.notifications
  FOR UPDATE
  USING (client_id = (SELECT auth.uid()))
  WITH CHECK (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS notifications_admin_insert ON public.notifications;
CREATE POLICY notifications_admin_insert ON public.notifications
  FOR INSERT
  WITH CHECK (public.is_admin());


-- ── activity_log ─────────────────────────────────────────────────────────────
-- Written only by lib/activity.ts, which holds the service role. No INSERT
-- policy: an append-only audit trail that any client can append to is not one.
DROP POLICY IF EXISTS activity_log_client_select ON public.activity_log;
CREATE POLICY activity_log_client_select ON public.activity_log
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS activity_log_admin_select ON public.activity_log;
CREATE POLICY activity_log_admin_select ON public.activity_log
  FOR SELECT
  USING (public.is_admin());


-- ── analytics_events ─────────────────────────────────────────────────────────
-- Written only by app/api/track/route.ts with the service role (the anon
-- client there is used solely to resolve the session user). 019's
-- `public_insert_analytics WITH CHECK (true)` therefore protected nothing and
-- let anyone with the publishable key forge traffic. Read side is service-role
-- too; the admin SELECT below exists for direct/Studio inspection.
DROP POLICY IF EXISTS analytics_events_admin_select ON public.analytics_events;
CREATE POLICY analytics_events_admin_select ON public.analytics_events
  FOR SELECT
  USING (public.is_admin());


-- ── app_errors ───────────────────────────────────────────────────────────────
-- The one place an unauthenticated visitor may write: a crashed client that
-- cannot authenticate still has to be able to report why. Bounded by the
-- length caps and the two-value type CHECK on the table.
DROP POLICY IF EXISTS app_errors_public_insert ON public.app_errors;
CREATE POLICY app_errors_public_insert ON public.app_errors
  FOR INSERT
  WITH CHECK (TRUE);

DROP POLICY IF EXISTS app_errors_admin_select ON public.app_errors;
CREATE POLICY app_errors_admin_select ON public.app_errors
  FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS app_errors_admin_update ON public.app_errors;
CREATE POLICY app_errors_admin_update ON public.app_errors
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── token_logs ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS token_logs_admin_all ON public.token_logs;
CREATE POLICY token_logs_admin_all ON public.token_logs
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── question_history / user_question_levels ──────────────────────────────────
DROP POLICY IF EXISTS question_history_self ON public.question_history;
CREATE POLICY question_history_self ON public.question_history
  FOR ALL
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS question_history_admin ON public.question_history;
CREATE POLICY question_history_admin ON public.question_history
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS user_question_levels_self ON public.user_question_levels;
CREATE POLICY user_question_levels_self ON public.user_question_levels
  FOR ALL
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS user_question_levels_admin ON public.user_question_levels;
CREATE POLICY user_question_levels_admin ON public.user_question_levels
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());


-- ── discover_* ───────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS discover_sessions_client_select ON public.discover_sessions;
CREATE POLICY discover_sessions_client_select ON public.discover_sessions
  FOR SELECT
  USING (client_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS discover_sessions_admin_all ON public.discover_sessions;
CREATE POLICY discover_sessions_admin_all ON public.discover_sessions
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS discover_messages_admin_all ON public.discover_messages;
CREATE POLICY discover_messages_admin_all ON public.discover_messages
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Written only by lib/services/discover-learning.service.ts under the service
-- role, so there is no INSERT policy. 036 shipped `WITH CHECK (true)`; 050
-- narrowed it to "session must be yours or anonymous", which still let anyone
-- stuff the aggregation for every anonymous session in the table.
DROP POLICY IF EXISTS discover_feedback_admin_select ON public.discover_feedback;
CREATE POLICY discover_feedback_admin_select ON public.discover_feedback
  FOR SELECT
  USING (public.is_admin());

-- Aggregated recommendation intelligence: which solutions convert for which
-- industry and pain. Admin read only; the engine itself uses the service role.
DROP POLICY IF EXISTS discover_patterns_admin_select ON public.discover_patterns;
CREATE POLICY discover_patterns_admin_select ON public.discover_patterns
  FOR SELECT
  USING (public.is_admin());


-- ── assistant_conversations ──────────────────────────────────────────────────
-- Written only by app/api/assistant/route.ts under the service role.
DROP POLICY IF EXISTS assistant_conversations_admin_select ON public.assistant_conversations;
CREATE POLICY assistant_conversations_admin_select ON public.assistant_conversations
  FOR SELECT
  USING (public.is_admin());

DROP POLICY IF EXISTS assistant_conversations_own_select ON public.assistant_conversations;
CREATE POLICY assistant_conversations_own_select ON public.assistant_conversations
  FOR SELECT
  USING (user_id IS NOT NULL AND user_id = (SELECT auth.uid()));


-- =============================================================================
-- SECTION D — functions & triggers
-- =============================================================================

-- ── updated_at ───────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS profiles_updated_at             ON public.profiles;
DROP TRIGGER IF EXISTS client_profiles_updated_at      ON public.client_profiles;
DROP TRIGGER IF EXISTS solutions_updated_at            ON public.solutions;
DROP TRIGGER IF EXISTS leads_updated_at                ON public.leads;
DROP TRIGGER IF EXISTS projects_updated_at             ON public.projects;
DROP TRIGGER IF EXISTS solution_assignments_updated_at ON public.solution_assignments;
DROP TRIGGER IF EXISTS tasks_updated_at                ON public.tasks;
DROP TRIGGER IF EXISTS client_tasks_updated_at         ON public.client_tasks;
DROP TRIGGER IF EXISTS developer_tasks_updated_at      ON public.developer_tasks;
DROP TRIGGER IF EXISTS invoices_updated_at             ON public.invoices;
DROP TRIGGER IF EXISTS referrals_updated_at            ON public.referrals;

CREATE TRIGGER profiles_updated_at             BEFORE UPDATE ON public.profiles             FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER client_profiles_updated_at      BEFORE UPDATE ON public.client_profiles      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER solutions_updated_at            BEFORE UPDATE ON public.solutions            FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER leads_updated_at                BEFORE UPDATE ON public.leads                FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER projects_updated_at             BEFORE UPDATE ON public.projects             FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER solution_assignments_updated_at BEFORE UPDATE ON public.solution_assignments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER tasks_updated_at                BEFORE UPDATE ON public.tasks                FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER client_tasks_updated_at         BEFORE UPDATE ON public.client_tasks         FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER developer_tasks_updated_at      BEFORE UPDATE ON public.developer_tasks      FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER invoices_updated_at             BEFORE UPDATE ON public.invoices             FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER referrals_updated_at            BEFORE UPDATE ON public.referrals            FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();


-- ── Signup: create the profile row ───────────────────── was: 001, 039, 049
-- Sanitisation is 049's (control characters stripped, whitespace collapsed,
-- length capped) because full_name arrives from attacker-controlled signup
-- metadata. Conflict handling is 039's, not 049's DO NOTHING: a user who
-- signs up again after an aborted flow, or whose row was pre-created by an
-- invite, must still get their name and phone filled in. COALESCE/NULLIF mean
-- the update can only ever add information, never blank an existing value.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_name  TEXT;
  v_phone TEXT;
BEGIN
  v_name  := COALESCE(NEW.raw_user_meta_data ->> 'full_name', '');
  v_phone := COALESCE(NEW.raw_user_meta_data ->> 'phone', '');

  v_name := substring(
              regexp_replace(
                regexp_replace(v_name, '[\x00-\x1F\x7F]', '', 'g'),
                '\s+', ' ', 'g')
              from 1 for 200);
  v_phone := substring(regexp_replace(v_phone, '[^0-9+\- ]', '', 'g') from 1 for 30);

  INSERT INTO public.profiles (id, full_name, phone, referral_code)
  VALUES (
    NEW.id,
    v_name,
    NULLIF(v_phone, ''),
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 8))
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    phone     = COALESCE(EXCLUDED.phone, public.profiles.phone);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ── Profile self-update guard ──────────────────────────────── was: 049
-- WHY current_user and not `auth.uid() IS NULL`: 049 treated a null uid as
-- proof of the service role, but an unauthenticated PostgREST request also has
-- a null uid. That check exempted anon from the guard entirely. current_user
-- names the role the request actually runs as, and anon is not on the list.
CREATE OR REPLACE FUNCTION public.guard_profile_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Cannot change own role' USING ERRCODE = '42501';
  END IF;
  IF NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
    RAISE EXCEPTION 'Cannot change ban status' USING ERRCODE = '42501';
  END IF;
  IF NEW.assigned_developer_id IS DISTINCT FROM OLD.assigned_developer_id THEN
    RAISE EXCEPTION 'Cannot self-assign a developer' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_self_update_guard ON public.profiles;
CREATE TRIGGER profiles_self_update_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_self_update();


-- ── Project update guard ─────────────────────────────────── was: 049
-- Role-aware column scope for projects.
--
-- Developer branch: 049 only protected client_id / developer_id /
-- assignment_id, leaving `stage` open. Stage changes fire
-- notify_project_stage_change(), so a developer could push arbitrary "your
-- project is live" alerts into a client's bell. Stage and deadline now belong
-- to admins only.
--
-- Client branch: the client may set is_approved, plus the single
-- client_review -> live | development transition that
-- app/api/projects/[id]/approve/route.ts performs on their behalf (it runs on
-- the user's own session, not the service role, and stamps the rejection
-- reason into stage_description). Nothing else on the row is theirs to touch.
CREATE OR REPLACE FUNCTION public.guard_project_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF v_uid IS NOT NULL AND OLD.developer_id = v_uid THEN
    IF NEW.stage         IS DISTINCT FROM OLD.stage
    OR NEW.deadline      IS DISTINCT FROM OLD.deadline
    OR NEW.client_id     IS DISTINCT FROM OLD.client_id
    OR NEW.developer_id  IS DISTINCT FROM OLD.developer_id
    OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
    THEN
      RAISE EXCEPTION
        'Developers may not change project stage, deadline or ownership'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF v_uid IS NOT NULL AND OLD.client_id = v_uid THEN
    IF (NEW.stage IS DISTINCT FROM OLD.stage
        OR NEW.stage_description IS DISTINCT FROM OLD.stage_description)
       AND NOT (OLD.stage = 'client_review' AND NEW.stage IN ('live', 'development'))
    THEN
      RAISE EXCEPTION
        'Clients may only move a project out of client_review'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.id                   IS DISTINCT FROM OLD.id
    OR NEW.client_id            IS DISTINCT FROM OLD.client_id
    OR NEW.developer_id         IS DISTINCT FROM OLD.developer_id
    OR NEW.assignment_id        IS DISTINCT FROM OLD.assignment_id
    OR NEW.solution_id          IS DISTINCT FROM OLD.solution_id
    OR NEW.solution_name        IS DISTINCT FROM OLD.solution_name
    OR NEW.name                 IS DISTINCT FROM OLD.name
    OR NEW.deadline             IS DISTINCT FROM OLD.deadline
    OR NEW.estimated_completion IS DISTINCT FROM OLD.estimated_completion
    OR NEW.notes                IS DISTINCT FROM OLD.notes
    OR NEW.created_at           IS DISTINCT FROM OLD.created_at
    THEN
      RAISE EXCEPTION
        'Clients may only approve or reject a project'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Not permitted to modify this project' USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS projects_update_guard ON public.projects;
CREATE TRIGGER projects_update_guard
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.guard_project_update();


-- ── Column allowlist guards ──────────────────────────────────────────────────
-- Row policies already say who may touch these rows; these say which columns.
DROP TRIGGER IF EXISTS support_messages_column_guard ON public.support_messages;
CREATE TRIGGER support_messages_column_guard
  BEFORE UPDATE ON public.support_messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_allowed_columns('read_at', 'updated_at');

DROP TRIGGER IF EXISTS notifications_column_guard ON public.notifications;
CREATE TRIGGER notifications_column_guard
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.guard_allowed_columns('is_read', 'updated_at');

DROP TRIGGER IF EXISTS client_tasks_column_guard ON public.client_tasks;
CREATE TRIGGER client_tasks_column_guard
  BEFORE UPDATE ON public.client_tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_allowed_columns('status', 'updated_at');


-- ── Project stage timestamp ──────────────────────────────────────── was: 003
CREATE OR REPLACE FUNCTION public.update_stage_timestamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    NEW.stage_updated_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_stage_timestamp ON public.projects;
CREATE TRIGGER projects_stage_timestamp
  BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.update_stage_timestamp();


-- ── Stage change notification ────────────────────────────────────── was: 018
-- `type` is passed explicitly even though the column now defaults to
-- 'general'. Belt and braces: the default is what stops a 23502 from rolling
-- back the caller's UPDATE, the explicit value is what makes the bell show the
-- right icon.
CREATE OR REPLACE FUNCTION public.notify_project_stage_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_label TEXT;
BEGIN
  IF OLD.stage IS NOT DISTINCT FROM NEW.stage THEN
    RETURN NEW;
  END IF;

  v_label := replace(NEW.stage, '_', ' ');

  INSERT INTO public.notifications (client_id, type, title, body, action_url)
  VALUES (
    NEW.client_id,
    'stage_change',
    substring('Project update: ' || COALESCE(NEW.solution_name, 'Your project') from 1 for 200),
    'Status moved to ' || initcap(v_label) || '.',
    '/dashboard/projects'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_stage_notification ON public.projects;
CREATE TRIGGER projects_stage_notification
  AFTER UPDATE OF stage ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.notify_project_stage_change();


-- ── mark_notifications_read ──────────────────────────────────────── was: 018
-- No parameter, by design. 018's version took p_client_id and, being SECURITY
-- DEFINER with no caller check, would happily mark any other user's
-- notifications read for them. A function with nothing to aim cannot be aimed.
DROP FUNCTION IF EXISTS public.mark_notifications_read(uuid);

CREATE OR REPLACE FUNCTION public.mark_notifications_read()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  UPDATE public.notifications
  SET is_read = TRUE
  WHERE client_id = (SELECT auth.uid())
    AND is_read = FALSE;
$$;

REVOKE ALL ON FUNCTION public.mark_notifications_read() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read() TO authenticated, service_role;


-- ── analytics_daily_overview ─────────────────────────────────────────────────
-- app/api/admin/track/route.ts has been calling this RPC since it was written;
-- no migration ever created it, so the call always failed and the dashboard
-- always fell back to bucketing raw events in JavaScript. Column names must be
-- exactly date / pageviews / sessions because that fallback builds the same
-- shape and the chart consumes both paths identically.
--
-- generate_series supplies the calendar so days with no traffic come back as
-- explicit zeros instead of gaps the chart would interpolate over.
CREATE OR REPLACE FUNCTION public.analytics_daily_overview(
  since_ts  timestamptz,
  days_back int
)
RETURNS TABLE ("date" date, pageviews bigint, sessions bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
#variable_conflict use_column
DECLARE
  v_days int := LEAST(GREATEST(COALESCE(days_back, 30), 1), 365);
BEGIN
  RETURN QUERY
  SELECT
    gs.day::date                                          AS "date",
    COUNT(e.id) FILTER (WHERE e.event = 'pageview')       AS pageviews,
    COUNT(DISTINCT e.session_id)                          AS sessions
  FROM generate_series(
         date_trunc('day', NOW()) - ((v_days - 1) * INTERVAL '1 day'),
         date_trunc('day', NOW()),
         INTERVAL '1 day'
       ) AS gs(day)
  LEFT JOIN public.analytics_events e
    ON  e.created_at >= gs.day
    AND e.created_at <  gs.day + INTERVAL '1 day'
    AND e.created_at >= COALESCE(since_ts, '-infinity'::timestamptz)
  GROUP BY gs.day
  ORDER BY gs.day;
END;
$$;

-- Admin analytics is a service-role route; nobody else needs this.
REVOKE ALL ON FUNCTION public.analytics_daily_overview(timestamptz, int) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.analytics_daily_overview(timestamptz, int) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analytics_daily_overview(timestamptz, int) TO service_role;


-- ── auto_resolve_app_errors ──────────────────────────── was: 031_app_errors_levels
-- Housekeeping for the error log: info noise ages out in an hour, warnings in
-- a day, real errors never auto-close.
CREATE OR REPLACE FUNCTION public.auto_resolve_app_errors()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.app_errors
  SET resolved = TRUE, auto_resolved = TRUE, resolved_at = NOW()
  WHERE resolved = FALSE
    AND level = 'info'
    AND created_at < NOW() - INTERVAL '1 hour';

  UPDATE public.app_errors
  SET resolved = TRUE, auto_resolved = TRUE, resolved_at = NOW()
  WHERE resolved = FALSE
    AND level = 'warning'
    AND created_at < NOW() - INTERVAL '24 hours';
END;
$$;

REVOKE ALL ON FUNCTION public.auto_resolve_app_errors() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auto_resolve_app_errors() TO service_role;


-- =============================================================================
-- SECTION E — storage
-- =============================================================================
-- Both buckets are private. Access is granted per object by the policies
-- below and surfaced to the app through short-lived signed URLs.

-- was: 020_developer_chat.sql (mime list)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-media', 'chat-media', FALSE, 10485760,
  ARRAY[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'video/mp4', 'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword', 'text/plain'
  ]
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs', 'payment-proofs', FALSE, 5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;


-- ── chat-media ───────────────────────────────────────────────────────────────
-- 020 scoped these to "any authenticated user", which meant any logged-in
-- customer could read every other customer's chat attachments. The owning
-- folder is the uploader's uid — app/api/chat/upload/route.ts writes
-- `${user.id}/${random}.${ext}` — so the folder is the access boundary.
DROP POLICY IF EXISTS chat_media_insert_own ON storage.objects;
CREATE POLICY chat_media_insert_own ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS chat_media_select_own ON storage.objects;
CREATE POLICY chat_media_select_own ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

DROP POLICY IF EXISTS chat_media_select_admin ON storage.objects;
CREATE POLICY chat_media_select_admin ON storage.objects
  FOR SELECT
  USING (bucket_id = 'chat-media' AND public.is_admin());

-- A developer can open the attachments of the clients assigned to them, and
-- only those.
DROP POLICY IF EXISTS chat_media_select_assigned_developer ON storage.objects;
CREATE POLICY chat_media_select_assigned_developer ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND public.is_assigned_developer_of_folder((storage.foldername(name))[1])
  );


-- ── payment-proofs ───────────────────────────────────────────────────────────
-- The shipped uploader (app/dashboard/billing/pay/[id]/page.tsx) writes
-- `proofs/${user.id}/${invoice}.${ext}`, so the uid is the *second* segment,
-- not the first. Both layouts are accepted so the current client keeps working
-- and a future one that drops the constant prefix does too; either way the
-- path must contain the caller's own uid, so nobody can reach another
-- client's proof. It uploads with upsert:true, hence the UPDATE policy.
DROP POLICY IF EXISTS payment_proofs_insert_own ON storage.objects;
CREATE POLICY payment_proofs_insert_own ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR ((storage.foldername(name))[1] = 'proofs'
          AND (storage.foldername(name))[2] = (SELECT auth.uid())::text)
    )
  );

DROP POLICY IF EXISTS payment_proofs_update_own ON storage.objects;
CREATE POLICY payment_proofs_update_own ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR ((storage.foldername(name))[1] = 'proofs'
          AND (storage.foldername(name))[2] = (SELECT auth.uid())::text)
    )
  )
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR ((storage.foldername(name))[1] = 'proofs'
          AND (storage.foldername(name))[2] = (SELECT auth.uid())::text)
    )
  );

DROP POLICY IF EXISTS payment_proofs_select_own ON storage.objects;
CREATE POLICY payment_proofs_select_own ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR ((storage.foldername(name))[1] = 'proofs'
          AND (storage.foldername(name))[2] = (SELECT auth.uid())::text)
    )
  );

-- Admins have to open the screenshot to reconcile the payment.
DROP POLICY IF EXISTS payment_proofs_select_admin ON storage.objects;
CREATE POLICY payment_proofs_select_admin ON storage.objects
  FOR SELECT
  USING (bucket_id = 'payment-proofs' AND public.is_admin());


-- =============================================================================
-- SECTION F — realtime
-- =============================================================================
-- Exactly the eight tables the frontend subscribes to with postgres_changes.
--
-- REPLICA IDENTITY FULL matters: every subscription in the app filters on a
-- non-primary-key column (client_id, developer_id, task_id). With the default
-- replica identity the WAL record carries only the key, the filter can never
-- match, and the subscription goes quiet without erroring — the hardest kind
-- of bug to see.
DO $$
DECLARE
  v_table text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'app_errors',
    'client_tasks',
    'developer_tasks',
    'dev_messages',
    'notifications',
    'projects',
    'support_messages',
    'task_messages'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;

    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_table);
  END LOOP;
END $$;


-- =============================================================================
-- SECTION G — indexes
-- =============================================================================
-- Foreign keys, the created_at DESC ordering every list view uses, and the
-- composite/partial indexes salvaged from the archived
-- frontend-supabase/perf_indexes.sql. Four groups from that file are dropped
-- because they index things that do not exist: solutions(status),
-- solution_stages(*), discover_sessions(user_id|lead_id) — the column is
-- client_id — and the crm_/erp_/orders/products tables.

-- profiles
CREATE INDEX IF NOT EXISTS idx_profiles_role          ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_role_fullname ON public.profiles(role, full_name);
CREATE INDEX IF NOT EXISTS idx_profiles_assigned_dev  ON public.profiles(assigned_developer_id) WHERE assigned_developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_referred_by   ON public.profiles(referred_by) WHERE referred_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_created_desc  ON public.profiles(created_at DESC);

-- client_profiles
CREATE INDEX IF NOT EXISTS idx_client_profiles_client ON public.client_profiles(client_id);

-- user_tiers / question engine
CREATE INDEX IF NOT EXISTS idx_user_tiers_updated_by      ON public.user_tiers(updated_by) WHERE updated_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_question_history_user_topic ON public.question_history(user_id, topic);
CREATE INDEX IF NOT EXISTS idx_question_history_served     ON public.question_history(served_at DESC);

-- admin_user_notes
CREATE INDEX IF NOT EXISTS idx_admin_user_notes_user   ON public.admin_user_notes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_user_notes_author ON public.admin_user_notes(author_id);

-- solutions
CREATE INDEX IF NOT EXISTS idx_solutions_category     ON public.solutions(category);
CREATE INDEX IF NOT EXISTS idx_solutions_published    ON public.solutions(is_published);
CREATE INDEX IF NOT EXISTS idx_solutions_featured     ON public.solutions(is_featured);
CREATE INDEX IF NOT EXISTS idx_solutions_created_desc ON public.solutions(created_at DESC);

-- leads
CREATE INDEX IF NOT EXISTS idx_leads_status         ON public.leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_email          ON public.leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_created_desc   ON public.leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_status_created ON public.leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_user           ON public.leads(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_source         ON public.leads(source) WHERE source IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_score_status   ON public.leads(qualification_score, status) WHERE qualification_score IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_converted      ON public.leads(converted_client_id) WHERE converted_client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_leads_preferred_sol  ON public.leads(preferred_solution_id) WHERE preferred_solution_id IS NOT NULL;

-- projects
CREATE INDEX IF NOT EXISTS idx_projects_client_id     ON public.projects(client_id);
CREATE INDEX IF NOT EXISTS idx_projects_developer_id  ON public.projects(developer_id) WHERE developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_assignment_id ON public.projects(assignment_id) WHERE assignment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_solution_id   ON public.projects(solution_id) WHERE solution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_projects_stage         ON public.projects(stage);
CREATE INDEX IF NOT EXISTS idx_projects_stage_updated ON public.projects(stage, stage_updated_at);
CREATE INDEX IF NOT EXISTS idx_projects_created_desc  ON public.projects(created_at DESC);

-- solution_assignments
CREATE INDEX IF NOT EXISTS idx_assign_client_id     ON public.solution_assignments(client_id);
CREATE INDEX IF NOT EXISTS idx_assign_solution_id   ON public.solution_assignments(solution_id);
CREATE INDEX IF NOT EXISTS idx_assign_project_id    ON public.solution_assignments(project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assign_status        ON public.solution_assignments(status);
CREATE INDEX IF NOT EXISTS idx_assign_client_status ON public.solution_assignments(client_id, status);
CREATE INDEX IF NOT EXISTS idx_assign_created_desc  ON public.solution_assignments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assign_pinned        ON public.solution_assignments(client_id, pinned) WHERE pinned = TRUE;

-- tasks
CREATE INDEX IF NOT EXISTS idx_tasks_project      ON public.tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status       ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_position     ON public.tasks(project_id, position, created_at);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to  ON public.tasks(assigned_to) WHERE assigned_to IS NOT NULL;

-- client_tasks
CREATE INDEX IF NOT EXISTS idx_client_tasks_client    ON public.client_tasks(client_id) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_tasks_developer ON public.client_tasks(developer_id) WHERE developer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_tasks_lead      ON public.client_tasks(lead_id) WHERE lead_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_client_tasks_status    ON public.client_tasks(status);
CREATE INDEX IF NOT EXISTS idx_client_tasks_created   ON public.client_tasks(created_at DESC);

-- task_messages
CREATE INDEX IF NOT EXISTS idx_task_messages_task   ON public.task_messages(task_id, created_at);
CREATE INDEX IF NOT EXISTS idx_task_messages_sender ON public.task_messages(sender_id);

-- developer_tasks
CREATE INDEX IF NOT EXISTS idx_developer_tasks_dev      ON public.developer_tasks(developer_id);
CREATE INDEX IF NOT EXISTS idx_developer_tasks_assigner ON public.developer_tasks(assigned_by) WHERE assigned_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_developer_tasks_status   ON public.developer_tasks(status);
CREATE INDEX IF NOT EXISTS idx_developer_tasks_created  ON public.developer_tasks(created_at DESC);

-- invoices
CREATE INDEX IF NOT EXISTS idx_invoices_client_id     ON public.invoices(client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status        ON public.invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_client_status ON public.invoices(client_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_status_client ON public.invoices(status, client_id);
CREATE INDEX IF NOT EXISTS idx_invoices_assignment_id ON public.invoices(assignment_id) WHERE assignment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_project_id    ON public.invoices(project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_created_desc  ON public.invoices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date      ON public.invoices(due_date) WHERE due_date IS NOT NULL;

-- support_messages
CREATE INDEX IF NOT EXISTS idx_support_msgs_client     ON public.support_messages(client_id, created_at);
CREATE INDEX IF NOT EXISTS idx_support_msgs_sender     ON public.support_messages(sender_id) WHERE sender_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_support_msgs_created    ON public.support_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_msgs_unread_cli ON public.support_messages(client_id) WHERE role = 'client' AND read_at IS NULL;

-- dev_messages
CREATE INDEX IF NOT EXISTS idx_dev_messages_dev     ON public.dev_messages(developer_id);
CREATE INDEX IF NOT EXISTS idx_dev_messages_sender  ON public.dev_messages(sender_id) WHERE sender_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_dev_messages_unread  ON public.dev_messages(developer_id, sender_role) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_dev_messages_created ON public.dev_messages(created_at DESC);

-- notifications
CREATE INDEX IF NOT EXISTS idx_notifications_client  ON public.notifications(client_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread  ON public.notifications(client_id, is_read, created_at DESC) WHERE is_read = FALSE;
CREATE INDEX IF NOT EXISTS idx_notifications_created ON public.notifications(created_at DESC);

-- activity_log
CREATE INDEX IF NOT EXISTS idx_activity_log_client ON public.activity_log(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_actor  ON public.activity_log(actor_id) WHERE actor_id IS NOT NULL;

-- referrals
CREATE UNIQUE INDEX IF NOT EXISTS idx_referrals_referrer_email ON public.referrals(referrer_id, referred_email);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer ON public.referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_status   ON public.referrals(status);
CREATE INDEX IF NOT EXISTS idx_referrals_referred ON public.referrals(referred_client_id) WHERE referred_client_id IS NOT NULL;

-- discover_*
CREATE INDEX IF NOT EXISTS idx_discover_sessions_client   ON public.discover_sessions(client_id) WHERE client_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_discover_sessions_created  ON public.discover_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discover_messages_session  ON public.discover_messages(session_id, created_at);
CREATE INDEX IF NOT EXISTS idx_discover_feedback_session  ON public.discover_feedback(session_id);
CREATE INDEX IF NOT EXISTS idx_discover_feedback_slug     ON public.discover_feedback(solution_slug);
CREATE INDEX IF NOT EXISTS idx_discover_feedback_created  ON public.discover_feedback(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discover_patterns_lookup   ON public.discover_patterns(industry, primary_pain, company_stage);
CREATE INDEX IF NOT EXISTS idx_discover_patterns_updated  ON public.discover_patterns(last_updated DESC);

-- assistant_conversations
CREATE INDEX IF NOT EXISTS idx_assistant_conv_user    ON public.assistant_conversations(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assistant_conv_session ON public.assistant_conversations(session_token) WHERE session_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assistant_conv_created ON public.assistant_conversations(created_at DESC);

-- analytics_events
CREATE INDEX IF NOT EXISTS idx_analytics_events_session      ON public.analytics_events(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_visitor      ON public.analytics_events(visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_ts     ON public.analytics_events(event, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_page         ON public.analytics_events(page, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created      ON public.analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_created ON public.analytics_events(user_id, created_at DESC) WHERE user_id IS NOT NULL;

-- app_errors
CREATE INDEX IF NOT EXISTS idx_app_errors_created  ON public.app_errors(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_errors_resolved ON public.app_errors(resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_errors_type     ON public.app_errors(type);
CREATE INDEX IF NOT EXISTS idx_app_errors_level    ON public.app_errors(level, resolved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_errors_user     ON public.app_errors(user_id) WHERE user_id IS NOT NULL;

-- token_logs
CREATE INDEX IF NOT EXISTS idx_token_logs_user_created ON public.token_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_token_logs_created      ON public.token_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_token_logs_status       ON public.token_logs(status);


-- Re-enable body validation for anything that runs after this file.
RESET check_function_bodies;
