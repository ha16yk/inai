-- ============================================================
-- 026_solutions.sql
-- Solutions catalogue — AI products offered by InAI
-- ============================================================

CREATE TABLE IF NOT EXISTS solutions (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             TEXT        NOT NULL UNIQUE CHECK (char_length(slug) <= 120 AND slug ~ '^[a-z0-9-]+$'),
  category         TEXT        NOT NULL CHECK (category IN ('crm','ai_agents','automations','computer_vision','erp','analytics')),

  -- Titles (multilingual)
  title_en         TEXT        NOT NULL CHECK (char_length(title_en) <= 200),
  title_am         TEXT        NOT NULL DEFAULT '' CHECK (char_length(title_am) <= 200),
  title_ru         TEXT        NOT NULL DEFAULT '' CHECK (char_length(title_ru) <= 200),

  -- Short descriptions (multilingual)
  short_desc_en    TEXT        NOT NULL CHECK (char_length(short_desc_en) <= 500),
  short_desc_am    TEXT        NOT NULL DEFAULT '',
  short_desc_ru    TEXT        NOT NULL DEFAULT '',

  -- Long descriptions (multilingual, optional)
  long_desc_en     TEXT,
  long_desc_am     TEXT,
  long_desc_ru     TEXT,

  -- Metadata
  industries       TEXT[]      NOT NULL DEFAULT '{}',
  complexity_rating INTEGER    NOT NULL DEFAULT 3 CHECK (complexity_rating BETWEEN 1 AND 5),
  roi_estimate     TEXT        CHECK (char_length(roi_estimate) <= 100),
  pricing_tier     TEXT        CHECK (pricing_tier IN ('starter','growth','enterprise','monthly','one_time','custom')),
  pricing_from     INTEGER     CHECK (pricing_from > 0),
  demo_type        TEXT        CHECK (demo_type IN ('voice','crm','cv','automation','erp','analytics')),

  -- Flags
  is_featured      BOOLEAN     NOT NULL DEFAULT FALSE,
  is_published     BOOLEAN     NOT NULL DEFAULT FALSE,

  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX solutions_category_idx   ON solutions(category);
CREATE INDEX solutions_published_idx  ON solutions(is_published);
CREATE INDEX solutions_featured_idx   ON solutions(is_featured);

CREATE TRIGGER solutions_updated_at
  BEFORE UPDATE ON solutions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS: public can read published solutions; admins have full access
ALTER TABLE solutions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "solutions_public_read" ON solutions
  FOR SELECT USING (is_published = TRUE);

CREATE POLICY "solutions_admin_all" ON solutions
  FOR ALL USING (
    auth.jwt() ->> 'role' = 'admin'
    OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'admin'
  );
