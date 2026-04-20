-- Migration 023: Developer assignment on client_tasks
--
-- Adds developer_id to client_tasks so admin can assign a specific developer.
-- Updates task_messages to allow 'developer' sender_role.
-- Adds RLS policies for developers to read/update their assigned tasks and messages.

-- Add developer_id column
ALTER TABLE client_tasks
  ADD COLUMN developer_id UUID REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX client_tasks_developer_idx ON client_tasks(developer_id);

-- Update task_messages sender_role constraint to include 'developer'
ALTER TABLE task_messages DROP CONSTRAINT task_messages_sender_role_check;
ALTER TABLE task_messages ADD CONSTRAINT task_messages_sender_role_check
  CHECK (sender_role IN ('admin', 'client', 'developer'));

-- Developer: read tasks assigned to them
CREATE POLICY "client_tasks_developer_read" ON client_tasks FOR SELECT
  USING (developer_id = auth.uid());

-- Developer: update status/fields of their assigned tasks
CREATE POLICY "client_tasks_developer_update" ON client_tasks FOR UPDATE
  USING (developer_id = auth.uid())
  WITH CHECK (developer_id = auth.uid());

-- Developer: read messages on their assigned tasks
CREATE POLICY "task_messages_developer_read" ON task_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM client_tasks WHERE id = task_id AND developer_id = auth.uid()
  ));

-- Developer: send messages on their assigned tasks
CREATE POLICY "task_messages_developer_insert" ON task_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM client_tasks WHERE id = task_id AND developer_id = auth.uid()
    )
  );
