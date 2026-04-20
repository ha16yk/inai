-- ============================================================
-- 030_profiles_rls.sql
-- Allow clients to read their assigned developer's profile.
-- Without this, client chat is stuck because the profiles query
-- for the assigned developer returns null (RLS blocks cross-user reads).
-- ============================================================

CREATE POLICY "profiles_client_read_assigned_developer"
  ON profiles FOR SELECT
  USING (
    -- The row being checked (profiles.id) is the developer's profile.
    -- The client can see it when their own profile's assigned_developer_id
    -- points to this developer.
    EXISTS (
      SELECT 1 FROM profiles me
      WHERE me.id = auth.uid()
        AND me.assigned_developer_id = profiles.id
    )
  );
