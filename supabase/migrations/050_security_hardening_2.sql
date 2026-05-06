-- 050_security_hardening_2.sql
-- Pre-launch hardening pass #2.
--
-- 1. Add discover_messages to supabase_realtime so admin /admin/discover and
--    /admin/insights see live session Q&A (Cycle 5 — was missing in 048).
-- 2. Tighten client_profiles "cp_own_write" — was FOR ALL (allows DELETE);
--    replace with FOR UPDATE only.
-- 3. Tighten assistant_conversations insert — was WITH CHECK (true) which let
--    any authenticated user impersonate another user_id. Bind to auth.uid()
--    for authenticated rows; allow user_id IS NULL for anonymous widget chats.
-- 4. Tighten discover_feedback insert — was WITH CHECK (true). Require the
--    referenced session to belong to the caller (or be anonymous).

-- ── 1. discover_messages realtime ────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'discover_messages')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND tablename = 'discover_messages'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE discover_messages;
  END IF;
END $$;

-- Notifications too — admin/dev/client all subscribe to it
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'notifications')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND tablename = 'notifications'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
  END IF;
END $$;

-- ── 2. client_profiles: FOR ALL → FOR UPDATE ─────────────────────────────
DROP POLICY IF EXISTS "cp_own_write" ON client_profiles;

CREATE POLICY "cp_own_update" ON client_profiles FOR UPDATE
  USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());

-- Insert is now service-role only (rows are seeded server-side at signup);
-- if client-side insert is needed, add an explicit FOR INSERT policy here.

-- ── 3. assistant_conversations: bind user_id to auth.uid() ───────────────
DROP POLICY IF EXISTS "ac_insert_all" ON assistant_conversations;

CREATE POLICY "ac_insert_self_or_anon" ON assistant_conversations FOR INSERT
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- ── 4. discover_feedback: require ownership of session (or anon session) ─
DROP POLICY IF EXISTS "df_service_insert" ON discover_feedback;

CREATE POLICY "df_insert_session_owner" ON discover_feedback FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM discover_sessions s
      WHERE s.id = discover_feedback.session_id
        AND (s.client_id IS NULL OR s.client_id = auth.uid())
    )
  );
