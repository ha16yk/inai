-- ============================================================
-- 010_roadmap.sql
-- Public roadmap items (admin-managed, public-readable)
-- ============================================================

CREATE TABLE roadmap_items (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_en       TEXT NOT NULL,
  title_am       TEXT NOT NULL,
  title_ru       TEXT NOT NULL,
  description_en TEXT,
  description_am TEXT,
  description_ru TEXT,
  status         TEXT NOT NULL DEFAULT 'planned'
                   CHECK (status IN ('planned', 'in_development', 'launched')),
  category       TEXT,
  expected_date  DATE,
  vote_count     INT  NOT NULL DEFAULT 0,
  position       INT  NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX roadmap_status_idx   ON roadmap_items(status);
CREATE INDEX roadmap_position_idx ON roadmap_items(position);

CREATE TRIGGER roadmap_updated_at
  BEFORE UPDATE ON roadmap_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE roadmap_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "roadmap_public_read"
  ON roadmap_items FOR SELECT
  USING (TRUE);

CREATE POLICY "roadmap_admin_write"
  ON roadmap_items FOR ALL
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- ── Supabase Storage Buckets ─────────────────────────────────
-- Run these via Supabase dashboard or CLI, not plain SQL:
-- supabase storage create-bucket invoices --public false
-- supabase storage create-bucket uploads --public false
-- supabase storage create-bucket demo-videos --public true

-- Storage RLS policies (applied via Supabase storage API):
-- invoices/   → admin write, client read own files (path: {client_id}/*)
-- uploads/    → project participants read/write (path: {project_id}/*)
-- demo-videos/ → public read, admin write
