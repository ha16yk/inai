-- ============================================================
-- 011_support_messages.sql
-- General support chat between clients and the AI agent.
-- Separate from project-scoped messages (006) because support
-- chat does not require a project_id.
-- ============================================================

CREATE TABLE support_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('client', 'agent')),
  content    TEXT NOT NULL CHECK (char_length(content) <= 4000),
  is_read    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX support_messages_client_idx  ON support_messages(client_id);
CREATE INDEX support_messages_unread_idx  ON support_messages(client_id, is_read) WHERE is_read = FALSE;

ALTER TABLE support_messages ENABLE ROW LEVEL SECURITY;

-- Clients can read their own messages; admins can read all
CREATE POLICY "support_messages_select"
  ON support_messages FOR SELECT
  USING (
    client_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Clients can only insert their own messages (backend inserts agent replies via service role)
CREATE POLICY "support_messages_client_insert"
  ON support_messages FOR INSERT
  WITH CHECK (client_id = auth.uid() AND role = 'client');
