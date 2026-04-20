-- ============================================================
-- 032_token_logs.sql
-- Gemini API token usage logging
-- ============================================================

CREATE TABLE token_logs (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  endpoint            TEXT        NOT NULL,
  model               TEXT        NOT NULL,
  prompt_tokens       INT         NOT NULL DEFAULT 0,
  completion_tokens   INT         NOT NULL DEFAULT 0,
  total_tokens        INT         NOT NULL DEFAULT 0,
  cost_estimate_usd   NUMERIC(12, 8) NOT NULL DEFAULT 0,
  status              TEXT        NOT NULL DEFAULT 'success'
                        CHECK (status IN ('success', 'error', 'rate_limited')),
  timestamp           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX token_logs_user_idx       ON token_logs(user_id);
CREATE INDEX token_logs_timestamp_idx  ON token_logs(timestamp DESC);
CREATE INDEX token_logs_status_idx     ON token_logs(status);

-- RLS: only admins and service role can read/write
ALTER TABLE token_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "token_logs_admin_all"
  ON token_logs FOR ALL
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
