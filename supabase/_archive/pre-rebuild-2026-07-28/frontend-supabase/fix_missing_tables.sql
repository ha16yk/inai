-- ============================================================
-- InAI — missing tables + schema corrections
-- Run this in Supabase Studio → SQL Editor
-- ============================================================

-- ── 1. support_messages — add missing columns ──────────────────────────────
-- These columns are required by /api/developer/chat and /api/dashboard/chat
ALTER TABLE public.support_messages
  ADD COLUMN IF NOT EXISTS sender_id  uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS media_url  text,
  ADD COLUMN IF NOT EXISTS media_type text CHECK (media_type IN ('image','file','video')),
  ADD COLUMN IF NOT EXISTS read_at    timestamptz;

-- Update the role CHECK so developers can send messages to clients
ALTER TABLE public.support_messages DROP CONSTRAINT IF EXISTS support_messages_role_check;
ALTER TABLE public.support_messages
  ADD CONSTRAINT support_messages_role_check
  CHECK (role IN ('client','agent','developer'));

-- ── 2. assistant_conversations — public chat widget history ────────────────
-- Required by /api/assistant to persist anonymous + authenticated conversations
CREATE TABLE IF NOT EXISTS public.assistant_conversations (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        REFERENCES auth.users(id),
  ip_hash       text,
  session_token text,
  role          text        NOT NULL CHECK (role IN ('user','assistant')),
  content       text        NOT NULL,
  created_at    timestamptz DEFAULT now()
);
ALTER TABLE public.assistant_conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users read own assistant conversations"
  ON public.assistant_conversations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "admins manage assistant_conversations"
  ON public.assistant_conversations FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ));

-- ── 3. dev_messages — admin ↔ developer private chat ──────────────────────
-- Required by /api/admin/dev-chat and /api/developer/admin-chat
CREATE TABLE IF NOT EXISTS public.dev_messages (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  developer_id uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_id    uuid        REFERENCES auth.users(id),
  sender_role  text        NOT NULL CHECK (sender_role IN ('developer','admin')),
  content      text,
  media_url    text,
  media_type   text        CHECK (media_type IN ('image','file','video')),
  read_at      timestamptz,
  created_at   timestamptz DEFAULT now()
);
ALTER TABLE public.dev_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "developers read own dev_messages"
  ON public.dev_messages FOR SELECT
  USING (auth.uid() = developer_id);

CREATE POLICY "admins manage dev_messages"
  ON public.dev_messages FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ));

-- ── 4. Enable realtime on new tables ──────────────────────────────────────
ALTER PUBLICATION supabase_realtime ADD TABLE public.assistant_conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.dev_messages;
