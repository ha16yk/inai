-- ============================================================
-- 037_assistant_conversations.sql
-- Persist public AssistantWidget conversations to Supabase.
-- Captures visitor Q&A for analytics and lead signals.
-- ============================================================

CREATE TABLE IF NOT EXISTS assistant_conversations (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        REFERENCES profiles(id) ON DELETE SET NULL,  -- null for anonymous
  ip_hash       TEXT,        -- SHA-256 hash of IP for anonymous session grouping (not raw IP)
  role          TEXT        NOT NULL CHECK (role IN ('user', 'assistant')),
  content       TEXT        NOT NULL CHECK (char_length(content) <= 2500),
  session_token TEXT,        -- client-generated token to group messages in a conversation
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ac_user_idx    ON assistant_conversations(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ac_session_idx ON assistant_conversations(session_token) WHERE session_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS ac_created_idx ON assistant_conversations(created_at DESC);

ALTER TABLE assistant_conversations ENABLE ROW LEVEL SECURITY;

-- Admin: full access for analytics
CREATE POLICY "ac_admin_all" ON assistant_conversations FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Service role inserts (anonymous + authenticated)
CREATE POLICY "ac_insert_all" ON assistant_conversations FOR INSERT
  WITH CHECK (true);

-- Auto-purge older than 90 days (run via pg_cron or scheduled function)
-- SELECT cron.schedule('purge-assistant-convos', '0 4 * * 0',
--   $$ DELETE FROM assistant_conversations WHERE created_at < NOW() - INTERVAL '90 days' $$);
