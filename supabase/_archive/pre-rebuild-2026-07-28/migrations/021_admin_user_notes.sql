-- Migration 021: Admin notes on users + banned_at cache on profiles
--
-- admin_user_notes: admins can tag free-form notes on any user
-- profiles.banned_at: denormalized cache for fast "is banned?" UI queries

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS admin_user_notes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  author_id  UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note       TEXT        NOT NULL CHECK (char_length(note) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS admin_user_notes_user_idx ON admin_user_notes(user_id, created_at DESC);

ALTER TABLE admin_user_notes ENABLE ROW LEVEL SECURITY;

-- Only admins can read/write notes (service role bypasses RLS from API)
CREATE POLICY "notes_admin_all" ON admin_user_notes FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
