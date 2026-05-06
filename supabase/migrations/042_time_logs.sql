-- 042_time_logs.sql
-- Developer time tracking per solution stage

CREATE TABLE IF NOT EXISTS time_logs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  solution_id      UUID REFERENCES solutions(id) ON DELETE SET NULL,
  project_id       UUID REFERENCES projects(id) ON DELETE CASCADE,
  stage            TEXT,
  started_at       TIMESTAMPTZ NOT NULL,
  ended_at         TIMESTAMPTZ,
  duration_minutes INTEGER,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS tl_developer_idx ON time_logs(developer_id);
CREATE INDEX IF NOT EXISTS tl_project_idx   ON time_logs(project_id);

ALTER TABLE time_logs ENABLE ROW LEVEL SECURITY;

-- Developers manage their own logs
CREATE POLICY "tl_developer_own" ON time_logs
  FOR ALL USING (developer_id = auth.uid())
  WITH CHECK (developer_id = auth.uid());

-- Admin reads all
CREATE POLICY "tl_admin_read" ON time_logs
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
