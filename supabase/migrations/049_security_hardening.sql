-- ============================================================
-- 049_security_hardening.sql
-- Pre-launch security audit fixes — closes RLS holes that allow:
--   1. Authenticated users inserting notifications for any other user
--      (combined with action_url, this is a phishing vector)
--   2. JWT-based admin role check on solutions (inconsistent with rest
--      of codebase that uses profiles.role as source of truth)
--   3. Public read of discover_patterns (leaks internal recommendation data)
--   4. Developers updating any field on assigned projects (incl. client_id)
--   5. Stored XSS / impersonation via unsanitized full_name on signup
-- ============================================================

-- ── Fix 1: notifications — drop overly permissive INSERT ─────
-- The previous policy `notifications_service_insert WITH CHECK (true)`
-- allowed ANY authenticated user to INSERT a notification for ANY
-- other user. Service role bypasses RLS regardless, so this policy
-- never had a legitimate purpose.
DROP POLICY IF EXISTS "notifications_service_insert" ON notifications;

-- Admins may still insert notifications via the existing admin policy
-- (notifications_admin_insert from migration 006). Backend services
-- continue to insert via SUPABASE_SERVICE_ROLE_KEY which bypasses RLS.

-- ── Fix 2: solutions — replace JWT-based admin check ─────────
-- The original policy in 026_solutions.sql used `auth.jwt() ->> 'role'`
-- and `app_metadata.role`. This is inconsistent with the rest of the
-- codebase which reads role from profiles.role. JWT claims can lag
-- behind profile changes (e.g., an admin demoted in profiles still
-- has role=admin in their cached JWT until re-login).
DROP POLICY IF EXISTS "solutions_admin_all" ON solutions;

CREATE POLICY "solutions_admin_all" ON solutions
  FOR ALL
  USING  (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── Fix 3: discover_patterns — restrict to admin only ────────
-- The previous `dp_service_read USING (true)` policy let any visitor
-- (authenticated or not) read aggregated recommendation patterns,
-- which is internal business intelligence (which solutions are
-- recommended for which industry/pain combinations, success rates).
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'discover_patterns'
  ) THEN
    DROP POLICY IF EXISTS "dp_service_read" ON discover_patterns;
  END IF;
END $$;

-- Admin read covered by existing dp_admin_all policy (if table exists).
-- Recommendation engine uses service role key (bypasses RLS).

-- ── Fix 4: projects — restrict developer field updates ───────
-- Previous policy allowed developers to UPDATE any column on
-- assigned projects, including client_id, developer_id, status,
-- deadline. They should only be able to update progress/stage fields.
-- Replace with a trigger-based field guard (cleaner than column-level
-- policy, which Postgres doesn't support directly on a row policy).
DROP POLICY IF EXISTS "projects_developer_update" ON projects;

CREATE POLICY "projects_developer_update" ON projects
  FOR UPDATE
  USING  (developer_id = auth.uid())
  WITH CHECK (developer_id = auth.uid());

CREATE OR REPLACE FUNCTION guard_project_developer_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role and admin: allow all updates
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RETURN NEW;
  END IF;

  -- Developers: reject changes to ownership/billing fields
  IF NEW.client_id    IS DISTINCT FROM OLD.client_id    OR
     NEW.developer_id IS DISTINCT FROM OLD.developer_id OR
     NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
  THEN
    RAISE EXCEPTION 'Developers may not modify project ownership fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_developer_field_guard ON projects;
CREATE TRIGGER projects_developer_field_guard
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION guard_project_developer_update();

-- ── Fix 5: handle_new_user — sanitize full_name on signup ────
-- The signup trigger reads raw_user_meta_data->>'full_name' which is
-- attacker-controlled at signup. React escapes by default so direct XSS
-- is unlikely, but we still strip control chars and cap length to
-- prevent DB bloat / UI overflow / future template injection bugs.
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name  TEXT;
  v_phone TEXT;
BEGIN
  v_name  := COALESCE(NEW.raw_user_meta_data->>'full_name', '');
  v_phone := COALESCE(NEW.raw_user_meta_data->>'phone',     '');

  -- Strip control chars (0x00-0x1F, 0x7F), collapse whitespace, cap 200 chars
  v_name  := substring(regexp_replace(regexp_replace(v_name,  '[\x00-\x1F\x7F]', '', 'g'), '\s+', ' ', 'g') from 1 for 200);
  v_phone := substring(regexp_replace(v_phone, '[^0-9+\- ]', '', 'g') from 1 for 30);

  INSERT INTO profiles (id, full_name, phone, referral_code)
  VALUES (
    NEW.id,
    v_name,
    NULLIF(v_phone, ''),
    upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- ── Fix 6: profiles_update_own — close role escalation gap ───
-- Original policy: USING (id = auth.uid()) WITH CHECK (id = auth.uid() AND role = 'client')
-- Bug: prevents developers from updating their own profile (role='developer'
-- fails the CHECK). Fix: allow self-update for client OR developer roles,
-- but never allow promoting yourself to admin.
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;

CREATE POLICY "profiles_update_own" ON profiles
  FOR UPDATE
  USING  (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role IN ('client', 'developer'));

-- Trigger to additionally lock the role column from self-modification
-- (defense in depth; CHECK only validates final value, not whether it changed).
CREATE OR REPLACE FUNCTION guard_profile_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RETURN NEW;
  END IF;
  -- Non-admins updating their own profile cannot change role or banned_at
  IF NEW.id = auth.uid() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Cannot change own role';
    END IF;
    IF NEW.banned_at IS DISTINCT FROM OLD.banned_at THEN
      RAISE EXCEPTION 'Cannot change ban status';
    END IF;
    IF NEW.assigned_developer_id IS DISTINCT FROM OLD.assigned_developer_id THEN
      RAISE EXCEPTION 'Cannot self-assign developer';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_self_update_guard ON profiles;
CREATE TRIGGER profiles_self_update_guard
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION guard_profile_self_update();
