-- Fix app_errors RLS to use profiles.role as source of truth,
-- consistent with the rest of the application.
-- Migration 027 used auth.jwt() ->> 'role' and user_metadata.role which
-- diverge from profiles.role and silently deny access from client queries.

ALTER TABLE app_errors DISABLE ROW LEVEL SECURITY;
ALTER TABLE app_errors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "admin_read_errors"  ON app_errors;
DROP POLICY IF EXISTS "admin_write_errors" ON app_errors;
DROP POLICY IF EXISTS "service_insert_errors" ON app_errors;

-- Anyone can insert (errors logged server-side via service role or anon)
CREATE POLICY "app_errors_insert"
  ON app_errors FOR INSERT
  WITH CHECK (true);

-- Only profiles with role = 'admin' can read
CREATE POLICY "app_errors_admin_select"
  ON app_errors FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );

-- Only profiles with role = 'admin' can update (e.g. mark resolved)
CREATE POLICY "app_errors_admin_update"
  ON app_errors FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
        AND profiles.role = 'admin'
    )
  );
