-- 041_client_profiles.sql
-- Extended client onboarding profile data

CREATE TABLE IF NOT EXISTS client_profiles (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE UNIQUE,
  company_name     TEXT,
  industry         TEXT,
  company_size     TEXT CHECK (company_size IN ('1-10','11-50','51-200','200+')),
  country          TEXT,
  city             TEXT,
  website          TEXT,
  goals            TEXT[] DEFAULT '{}',
  referral_source  TEXT,
  onboarding_done  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS client_profiles_client_idx ON client_profiles(client_id);

ALTER TABLE client_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cp_own_read" ON client_profiles
  FOR SELECT USING (client_id = auth.uid());

CREATE POLICY "cp_own_write" ON client_profiles
  FOR ALL USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());

CREATE POLICY "cp_admin_all" ON client_profiles
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );
