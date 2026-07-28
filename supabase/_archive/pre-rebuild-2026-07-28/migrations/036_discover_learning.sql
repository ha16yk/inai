-- ============================================================
-- 036_discover_learning.sql
-- Self-learning discovery system:
--   1. discover_sessions   – quiz answers + AI recommendations (if not yet created)
--   2. discover_messages   – per-turn Q&A log (if not yet created)
--   3. discover_feedback   – user interactions with recommendations
--   4. discover_patterns   – aggregated solution success rates by context bucket
-- ============================================================

-- ── 1. discover_sessions ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS discover_sessions (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id           UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  quiz_answers        JSONB       NOT NULL DEFAULT '{}',
  ai_recommendations  JSONB       NOT NULL DEFAULT '[]',
  session_summary     TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ds_client_idx  ON discover_sessions(client_id);
CREATE INDEX IF NOT EXISTS ds_created_idx ON discover_sessions(created_at DESC);

ALTER TABLE discover_sessions ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ds_admin_all' AND tablename = 'discover_sessions') THEN
    CREATE POLICY "ds_admin_all" ON discover_sessions FOR ALL
      USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'ds_client_own' AND tablename = 'discover_sessions') THEN
    CREATE POLICY "ds_client_own" ON discover_sessions FOR SELECT
      USING (client_id = auth.uid());
  END IF;
END $$;

-- ── 2. discover_messages ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS discover_messages (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  UUID        NOT NULL REFERENCES discover_sessions(id) ON DELETE CASCADE,
  role        TEXT        NOT NULL CHECK (role IN ('client', 'ai')),
  content     TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dm_session_idx ON discover_messages(session_id);

ALTER TABLE discover_messages ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'dm_admin_all' AND tablename = 'discover_messages') THEN
    CREATE POLICY "dm_admin_all" ON discover_messages FOR ALL
      USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
  END IF;
END $$;

-- ── 3. discover_feedback ─────────────────────────────────────
-- Tracks every time a user interacts with a recommendation.
-- action: 'view_solution' | 'book_demo' | 'dismiss'
CREATE TABLE IF NOT EXISTS discover_feedback (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id     UUID        NOT NULL REFERENCES discover_sessions(id) ON DELETE CASCADE,
  solution_slug  TEXT        NOT NULL,
  action         TEXT        NOT NULL CHECK (action IN ('view_solution', 'book_demo', 'dismiss')),
  rank_position  INT,          -- 1-based position in the recommendation list
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS df_session_idx  ON discover_feedback(session_id);
CREATE INDEX IF NOT EXISTS df_slug_idx     ON discover_feedback(solution_slug);
CREATE INDEX IF NOT EXISTS df_created_idx  ON discover_feedback(created_at DESC);

ALTER TABLE discover_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "df_admin_all" ON discover_feedback FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Allow service role inserts (anonymous users)
CREATE POLICY "df_service_insert" ON discover_feedback FOR INSERT
  WITH CHECK (true);

-- ── 4. discover_patterns ─────────────────────────────────────
-- Aggregated intelligence bucket: (industry, primary_pain, company_stage)
-- → which solutions got clicks/bookings, with confidence scores.
--
-- solution_scores: { [slug]: { views: N, bookings: N, score: 0-1 } }
-- last_updated: when patterns were last refreshed
CREATE TABLE IF NOT EXISTS discover_patterns (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  industry        TEXT        NOT NULL DEFAULT '',
  primary_pain    TEXT        NOT NULL DEFAULT '',
  company_stage   TEXT        NOT NULL DEFAULT '',
  solution_scores JSONB       NOT NULL DEFAULT '{}',
  sample_count    INT         NOT NULL DEFAULT 0,
  confidence      FLOAT       NOT NULL DEFAULT 0.0,  -- 0–1, increases with sample_count
  last_updated    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (industry, primary_pain, company_stage)
);

CREATE INDEX IF NOT EXISTS dp_lookup_idx ON discover_patterns(industry, primary_pain, company_stage);
CREATE INDEX IF NOT EXISTS dp_updated_idx ON discover_patterns(last_updated DESC);

ALTER TABLE discover_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "dp_admin_all" ON discover_patterns FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Service role can read/write patterns (used by recommendation engine)
CREATE POLICY "dp_service_read" ON discover_patterns FOR SELECT
  USING (true);
