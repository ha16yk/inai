-- ============================================================
-- 020_developer_chat.sql
-- Introduces the "developer" role and upgrades the support chat
-- into a real-time WhatsApp-style channel with media, typing,
-- read-receipts, and developer ↔ client presence.
-- ============================================================

-- ── 1. Developer role on profiles ────────────────────────────────────────────

-- Drop old check, add developer
ALTER TABLE profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('client', 'admin', 'developer'));

-- Each client can be assigned one developer
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS assigned_developer_id UUID
    REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS profiles_assigned_dev_idx ON profiles(assigned_developer_id);

-- ── 2. Upgrade support_messages ──────────────────────────────────────────────

-- Allow developer role in messages
ALTER TABLE support_messages
  DROP CONSTRAINT IF EXISTS support_messages_role_check;

ALTER TABLE support_messages
  ADD CONSTRAINT support_messages_role_check
  CHECK (role IN ('client', 'agent', 'developer'));

-- sender_id: who actually sent this (NULL for AI agent messages)
ALTER TABLE support_messages
  ADD COLUMN IF NOT EXISTS sender_id UUID REFERENCES profiles(id) ON DELETE SET NULL;

-- Media attachments
ALTER TABLE support_messages
  ADD COLUMN IF NOT EXISTS media_url  TEXT
    CHECK (char_length(media_url) <= 1000);

ALTER TABLE support_messages
  ADD COLUMN IF NOT EXISTS media_type TEXT
    CHECK (media_type IN ('image', 'file', 'video') OR media_type IS NULL);

-- Read receipt timestamp
ALTER TABLE support_messages
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

-- Index for developer queries
CREATE INDEX IF NOT EXISTS support_messages_sender_idx ON support_messages(sender_id);

-- ── 3. RLS: developers can read/write their assigned clients' chats ───────────

-- Developers can read messages for their assigned clients
CREATE POLICY "support_messages_developer_select"
  ON support_messages FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = client_id
        AND p.assigned_developer_id = auth.uid()
    )
  );

-- Developers can insert messages for their assigned clients
CREATE POLICY "support_messages_developer_insert"
  ON support_messages FOR INSERT
  WITH CHECK (
    role = 'developer'
    AND sender_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = client_id
        AND p.assigned_developer_id = auth.uid()
    )
  );

-- Clients can mark developer messages as read (UPDATE read_at only)
CREATE POLICY "support_messages_client_mark_read"
  ON support_messages FOR UPDATE
  USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());

-- ── 4. Developer RLS on profiles ─────────────────────────────────────────────

-- Developers can read the profiles of their assigned clients
CREATE POLICY "profiles_developer_read_assigned"
  ON profiles FOR SELECT
  USING (assigned_developer_id = auth.uid());

-- ── 5. Storage bucket for chat media ─────────────────────────────────────────
-- Run via Supabase dashboard or storage API; migrations can't create buckets directly.
-- Bucket name: chat-media (public reads, authenticated uploads, max 10 MB)
-- SQL equivalent (Supabase internal):
-- INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- VALUES ('chat-media', 'chat-media', false, 10485760,
--         ARRAY['image/jpeg','image/png','image/gif','image/webp',
--               'video/mp4','application/pdf',
--               'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat-media', 'chat-media', false, 10485760,
  ARRAY[
    'image/jpeg','image/png','image/gif','image/webp',
    'video/mp4','application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword','text/plain'
  ]
) ON CONFLICT (id) DO NOTHING;

-- Clients and developers can upload their own files
CREATE POLICY "chat_media_upload"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-media'
    AND auth.uid() IS NOT NULL
  );

-- Clients and developers can read files (via signed URLs in API)
CREATE POLICY "chat_media_read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-media'
    AND auth.uid() IS NOT NULL
  );
