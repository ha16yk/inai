-- ============================================================
-- 015_client_tasks_chat.sql
-- Client-linked to-do tasks with per-task chat threads
-- Admin creates tasks, client sees their own + can chat
-- ============================================================

CREATE TABLE client_tasks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT        NOT NULL CHECK (char_length(title) <= 300),
  description TEXT        CHECK (char_length(description) <= 3000),
  status      TEXT        NOT NULL DEFAULT 'todo'
                CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority    TEXT        NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low', 'medium', 'high')),
  -- Link to the logged-in client (profiles)
  client_id   UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  -- Link to a lead record (for contacts not yet users)
  lead_id     UUID        REFERENCES leads(id) ON DELETE SET NULL,
  due_date    DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX client_tasks_client_idx ON client_tasks(client_id);
CREATE INDEX client_tasks_lead_idx   ON client_tasks(lead_id);
CREATE INDEX client_tasks_status_idx ON client_tasks(status);

CREATE TRIGGER client_tasks_updated_at
  BEFORE UPDATE ON client_tasks
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE client_tasks ENABLE ROW LEVEL SECURITY;

-- Admin: full access
CREATE POLICY "client_tasks_admin_all" ON client_tasks FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Client: read their own tasks only
CREATE POLICY "client_tasks_client_read" ON client_tasks FOR SELECT
  USING (client_id = auth.uid());

-- ── Per-task chat messages ────────────────────────────────────
CREATE TABLE task_messages (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     UUID        NOT NULL REFERENCES client_tasks(id) ON DELETE CASCADE,
  sender_id   UUID        NOT NULL REFERENCES profiles(id),
  sender_role TEXT        NOT NULL CHECK (sender_role IN ('admin', 'client')),
  content     TEXT        NOT NULL CHECK (char_length(content) <= 4000),
  is_read     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX task_messages_task_idx   ON task_messages(task_id);
CREATE INDEX task_messages_sender_idx ON task_messages(sender_id);

ALTER TABLE task_messages ENABLE ROW LEVEL SECURITY;

-- Admin: full access
CREATE POLICY "task_messages_admin_all" ON task_messages FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Client: read + insert on tasks they own
CREATE POLICY "task_messages_client_read" ON task_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM client_tasks WHERE id = task_id AND client_id = auth.uid()
  ));

CREATE POLICY "task_messages_client_insert" ON task_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM client_tasks WHERE id = task_id AND client_id = auth.uid()
    )
  );
