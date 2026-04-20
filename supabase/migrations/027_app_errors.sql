-- ============================================================
-- 027_app_errors.sql
-- Application error log — frontend + backend errors
-- ============================================================

CREATE TABLE IF NOT EXISTS app_errors (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  type        TEXT        NOT NULL DEFAULT 'frontend' CHECK (type IN ('frontend','backend')),
  message     TEXT        NOT NULL CHECK (char_length(message) <= 2000),
  stack       TEXT        CHECK (char_length(stack) <= 5000),
  url         TEXT        CHECK (char_length(url) <= 500),
  user_id     UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved    BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX app_errors_resolved_idx   ON app_errors(resolved);
CREATE INDEX app_errors_created_at_idx ON app_errors(created_at DESC);
CREATE INDEX app_errors_type_idx       ON app_errors(type);

-- RLS: only admins can read errors; anyone (including unauthenticated) can insert
ALTER TABLE app_errors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "app_errors_insert_public" ON app_errors
  FOR INSERT WITH CHECK (TRUE);

CREATE POLICY "app_errors_admin_read" ON app_errors
  FOR SELECT USING (
    auth.jwt() ->> 'role' = 'admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "app_errors_admin_update" ON app_errors
  FOR UPDATE USING (
    auth.jwt() ->> 'role' = 'admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
  );
