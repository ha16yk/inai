-- ============================================================
-- 024_developer_tasks.sql
-- Personal task board for developers (assigned by admin or self)
-- ============================================================

CREATE TABLE IF NOT EXISTS developer_tasks (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_by  UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  title        TEXT        NOT NULL CHECK (char_length(title) <= 200),
  description  TEXT        CHECK (char_length(description) <= 2000),
  status       TEXT        NOT NULL DEFAULT 'todo'
                 CHECK (status IN ('todo', 'in_progress', 'done')),
  priority     TEXT        NOT NULL DEFAULT 'medium'
                 CHECK (priority IN ('low', 'medium', 'high')),
  due_date     DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS developer_tasks_dev_idx    ON developer_tasks(developer_id);
CREATE INDEX IF NOT EXISTS developer_tasks_status_idx ON developer_tasks(status);

CREATE TRIGGER developer_tasks_updated_at
  BEFORE UPDATE ON developer_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE developer_tasks ENABLE ROW LEVEL SECURITY;

-- Admin: full access to all developer tasks
CREATE POLICY "developer_tasks_admin_all" ON developer_tasks FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Developer: read and update only their own tasks
CREATE POLICY "developer_tasks_owner_select" ON developer_tasks FOR SELECT
  USING (developer_id = auth.uid());

CREATE POLICY "developer_tasks_owner_insert" ON developer_tasks FOR INSERT
  WITH CHECK (developer_id = auth.uid());

CREATE POLICY "developer_tasks_owner_update" ON developer_tasks FOR UPDATE
  USING (developer_id = auth.uid())
  WITH CHECK (developer_id = auth.uid());

CREATE POLICY "developer_tasks_owner_delete" ON developer_tasks FOR DELETE
  USING (developer_id = auth.uid());
