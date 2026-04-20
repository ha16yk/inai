-- ============================================================
-- 028_leads_columns.sql
-- Add missing columns that API routes expect on the leads table.
-- Migration 007 only created the book-demo schema; phone, source,
-- message, follow_up_count were added by the API later but never
-- in a migration. Safe to re-run (IF NOT EXISTS).
-- Also fixes the generated "name" column: replace it with a plain
-- writable TEXT column so the scraper save route can INSERT into it.
-- ============================================================

-- 1. Drop the GENERATED column from 017_cleanup (it blocks INSERT).
ALTER TABLE leads DROP COLUMN IF EXISTS name;

-- 2. Add name as a plain writable alias for full_name.
--    Existing rows will get NULL, then we backfill from full_name.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS name TEXT;
UPDATE leads SET name = full_name WHERE name IS NULL AND full_name IS NOT NULL;

-- 3. Missing columns used by /api/leads and /api/admin/leads/scraper/save
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone          TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source         TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS follow_up_count INT NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS message        TEXT;

-- 4. Index for source-based queries
CREATE INDEX IF NOT EXISTS leads_source_idx ON leads(source) WHERE source IS NOT NULL;
