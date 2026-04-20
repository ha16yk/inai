-- Migration 022: Add missing profile columns
-- Safe to run multiple times (IF NOT EXISTS on each column)

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS company_name        TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS industry            TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS phone               TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS company_size        TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS preferred_language  TEXT NOT NULL DEFAULT 'en';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS referred_by         UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS assigned_developer_id UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banned_at           TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS onboarding_complete BOOLEAN NOT NULL DEFAULT FALSE;

-- Widen role constraint to include developer
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('client', 'admin', 'developer'));
