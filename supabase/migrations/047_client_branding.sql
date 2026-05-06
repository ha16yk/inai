-- 047_client_branding.sql
-- Per-client white-label branding configuration

CREATE TABLE IF NOT EXISTS client_branding (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  company_name          TEXT,
  logo_url              TEXT,
  favicon_url           TEXT,
  primary_color         TEXT NOT NULL DEFAULT '#00D4D0',
  secondary_color       TEXT NOT NULL DEFAULT '#0A0A0F',
  accent_color          TEXT NOT NULL DEFAULT '#00D4D0',
  font_family           TEXT NOT NULL DEFAULT 'Inter',
  custom_domain         TEXT,
  hide_inai_branding    BOOLEAN NOT NULL DEFAULT FALSE,
  welcome_message       TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE client_branding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cb_client_read" ON client_branding
  FOR SELECT USING (client_id = auth.uid());

CREATE POLICY "cb_admin_all" ON client_branding
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
