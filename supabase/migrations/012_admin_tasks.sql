-- ============================================================
-- 012_admin_tasks.sql
-- Internal admin kanban board (not linked to client projects)
-- ============================================================

CREATE TABLE admin_tasks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT        NOT NULL CHECK (char_length(title) <= 200),
  description TEXT        CHECK (char_length(description) <= 2000),
  column      TEXT        NOT NULL DEFAULT 'todo'
                CHECK (column IN ('todo', 'in_progress', 'review', 'done')),
  checklist   JSONB       NOT NULL DEFAULT '[]',
  -- checklist item shape: { text: string, done: boolean }
  project_id  UUID        REFERENCES projects(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX admin_tasks_column_idx ON admin_tasks(column);

CREATE TRIGGER admin_tasks_updated_at
  BEFORE UPDATE ON admin_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS — admin-only; no client access
ALTER TABLE admin_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin_tasks_admin_all"
  ON admin_tasks FOR ALL
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
