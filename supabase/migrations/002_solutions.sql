-- ============================================================
-- 002_solutions.sql
-- Solution catalog — 79 AI solutions, multilingual
-- ============================================================

CREATE TABLE solutions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category          TEXT NOT NULL
                      CHECK (category IN (
                        'crm', 'ai_agents', 'automations',
                        'computer_vision', 'erp', 'analytics'
                      )),
  slug              TEXT UNIQUE NOT NULL,

  -- Multilingual fields
  title_en          TEXT NOT NULL,
  title_am          TEXT NOT NULL,
  title_ru          TEXT NOT NULL,

  short_desc_en     TEXT NOT NULL,
  short_desc_am     TEXT NOT NULL,
  short_desc_ru     TEXT NOT NULL,

  long_desc_en      TEXT,
  long_desc_am      TEXT,
  long_desc_ru      TEXT,

  pain_points_en    TEXT[] NOT NULL DEFAULT '{}',
  pain_points_am    TEXT[] NOT NULL DEFAULT '{}',
  pain_points_ru    TEXT[] NOT NULL DEFAULT '{}',

  features_en       TEXT[] NOT NULL DEFAULT '{}',
  features_am       TEXT[] NOT NULL DEFAULT '{}',
  features_ru       TEXT[] NOT NULL DEFAULT '{}',

  -- Classification
  industries        TEXT[] NOT NULL DEFAULT '{}',
  complexity_rating INT    CHECK (complexity_rating BETWEEN 1 AND 5),
  roi_estimate      TEXT,

  -- Pricing
  pricing_tier      TEXT   CHECK (pricing_tier IN ('monthly', 'one_time', 'custom')),
  pricing_from      INT,
  setup_days        INT,

  -- Demo
  demo_type         TEXT   CHECK (demo_type IN (
                      'voice', 'crm', 'cv', 'automation', 'erp', 'analytics'
                    )),

  -- Meta
  og_image_url      TEXT,
  is_featured       BOOLEAN NOT NULL DEFAULT FALSE,
  is_published      BOOLEAN NOT NULL DEFAULT TRUE,
  view_count        INT     NOT NULL DEFAULT 0,

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX solutions_category_idx ON solutions(category);
CREATE INDEX solutions_published_idx ON solutions(is_published);
CREATE INDEX solutions_featured_idx ON solutions(is_featured);

CREATE TRIGGER solutions_updated_at
  BEFORE UPDATE ON solutions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS — solutions are public for reading; only admin can write
ALTER TABLE solutions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "solutions_public_read"
  ON solutions FOR SELECT
  USING (is_published = TRUE OR EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "solutions_admin_write"
  ON solutions FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "solutions_admin_update"
  ON solutions FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "solutions_admin_delete"
  ON solutions FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
