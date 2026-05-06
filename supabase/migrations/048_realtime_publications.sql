-- 048_realtime_publications.sql
-- Add core tables to supabase_realtime publication so client/dev/admin
-- panels can subscribe to live updates across the system.

DO $$
BEGIN
  -- projects: stage changes propagate to client + admin live
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'projects'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE projects;
  END IF;

  -- invoices: status flips, new invoices appear live in client billing
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'invoices'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE invoices;
  END IF;

  -- solution_assignments: client sees new assignments live
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'solution_assignments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE solution_assignments;
  END IF;

  -- support_messages: live chat across panels
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'support_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE support_messages;
  END IF;

  -- dev_messages: admin ↔ dev chat
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name='dev_messages')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime' AND tablename = 'dev_messages'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE dev_messages;
  END IF;
END $$;
