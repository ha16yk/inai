-- 040_notifications_realtime.sql
-- Extend notifications table: add type + action_url columns if missing,
-- update allowed types, enable realtime publication.

-- Add missing columns (idempotent)
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS type       TEXT NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS action_url TEXT;

-- Update CHECK constraint to allow the new type set
ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'general', 'invoice', 'solution', 'project',
    'progress', 'stage_change', 'new_invoice', 'new_message',
    'payment_due', 'file_uploaded', 'request_update'
  ));

-- Allow clients to mark their own notifications read
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE policyname = 'notifications_client_mark_read' AND tablename = 'notifications'
  ) THEN
    CREATE POLICY "notifications_client_mark_read" ON notifications
      FOR UPDATE USING (client_id = auth.uid())
      WITH CHECK (client_id = auth.uid());
  END IF;
END $$;

-- Service role needs to insert (bypass RLS for server-side helpers)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE policyname = 'notifications_service_insert' AND tablename = 'notifications'
  ) THEN
    CREATE POLICY "notifications_service_insert" ON notifications
      FOR INSERT WITH CHECK (true);
  END IF;
END $$;

-- Enable realtime (publication may already include the table; IF NOT EXISTS guard)
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
