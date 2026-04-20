-- ============================================================
-- 025_dev_messages.sql
-- Direct messaging channel between admin and individual developers
-- ============================================================

CREATE TABLE IF NOT EXISTS dev_messages (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_id    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  sender_role  TEXT        NOT NULL CHECK (sender_role IN ('admin', 'developer')),
  content      TEXT        NOT NULL CHECK (char_length(content) <= 4000),
  read_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dev_messages_dev_idx    ON dev_messages(developer_id);
CREATE INDEX IF NOT EXISTS dev_messages_sender_idx ON dev_messages(sender_id);
CREATE INDEX IF NOT EXISTS dev_messages_read_idx   ON dev_messages(read_at) WHERE read_at IS NULL;

ALTER TABLE dev_messages ENABLE ROW LEVEL SECURITY;

-- Admin: full access to all developer messages
CREATE POLICY "dev_messages_admin_all" ON dev_messages FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Developer: can only read and write messages in their own thread
CREATE POLICY "dev_messages_developer_select" ON dev_messages FOR SELECT
  USING (developer_id = auth.uid());

CREATE POLICY "dev_messages_developer_insert" ON dev_messages FOR INSERT
  WITH CHECK (developer_id = auth.uid() AND sender_id = auth.uid() AND sender_role = 'developer');

CREATE POLICY "dev_messages_developer_update" ON dev_messages FOR UPDATE
  USING (developer_id = auth.uid())
  WITH CHECK (developer_id = auth.uid());
