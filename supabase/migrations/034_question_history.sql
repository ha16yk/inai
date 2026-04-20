-- ============================================================
-- 034_question_history.sql
-- Hashed question history for anti-repetition (30-day window)
-- ============================================================

CREATE TABLE question_history (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question_hash TEXT        NOT NULL,
  topic         TEXT        NOT NULL,
  served_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX question_history_user_topic_idx ON question_history(user_id, topic);
CREATE INDEX question_history_served_idx     ON question_history(served_at DESC);

-- Auto-purge entries older than 30 days (run via pg_cron or Supabase scheduled function)
-- SELECT cron.schedule('purge-question-history', '0 3 * * *',
--   $$ DELETE FROM question_history WHERE served_at < NOW() - INTERVAL '30 days' $$);

ALTER TABLE question_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "question_history_self"
  ON question_history FOR ALL
  USING (user_id = auth.uid());

CREATE POLICY "question_history_admin"
  ON question_history FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
