-- ============================================================
-- 033_user_tiers.sql
-- Per-user API tier & custom rate-limit overrides
-- ============================================================

CREATE TABLE user_tiers (
  user_id                 UUID  PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  tier                    TEXT  NOT NULL DEFAULT 'free'
                            CHECK (tier IN ('free', 'standard', 'premium', 'admin')),
  custom_requests_per_min INT,   -- NULL = use tier default
  custom_tokens_per_day   INT,
  custom_tokens_per_month INT,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by              UUID  REFERENCES profiles(id) ON DELETE SET NULL
);

-- Adaptive skill levels per user per topic (for question engine)
CREATE TABLE user_question_levels (
  user_id    UUID  NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  topic      TEXT  NOT NULL,
  difficulty TEXT  NOT NULL DEFAULT 'beginner'
               CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, topic)
);

-- RLS
ALTER TABLE user_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_question_levels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_tiers_admin_all"
  ON user_tiers FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "user_tiers_self_read"
  ON user_tiers FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "user_question_levels_self"
  ON user_question_levels FOR ALL
  USING (user_id = auth.uid());

CREATE POLICY "user_question_levels_admin"
  ON user_question_levels FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
