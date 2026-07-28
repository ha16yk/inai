-- ============================================================
-- 031_fixes.sql
-- Ensures all columns expected by the UI actually exist in the DB.
-- Safe to run multiple times (IF NOT EXISTS / idempotent).
-- ============================================================

-- ── leads table ──────────────────────────────────────────────────────────────
-- Drop generated name column if it exists (blocks INSERT)
ALTER TABLE leads DROP COLUMN IF EXISTS name;
-- Re-add as plain writable column
ALTER TABLE leads ADD COLUMN IF NOT EXISTS name          TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS phone         TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source        TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS follow_up_count INT NOT NULL DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS message       TEXT;
-- Back-fill name from full_name
UPDATE leads SET name = full_name WHERE name IS NULL AND full_name IS NOT NULL;
CREATE INDEX IF NOT EXISTS leads_source_idx ON leads(source) WHERE source IS NOT NULL;

-- ── app_errors table ─────────────────────────────────────────────────────────
-- level distinguishes info / warning / error logs
ALTER TABLE app_errors ADD COLUMN IF NOT EXISTS level         TEXT NOT NULL DEFAULT 'error'
  CHECK (level IN ('info','warning','error'));
ALTER TABLE app_errors ADD COLUMN IF NOT EXISTS auto_resolved BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE app_errors ADD COLUMN IF NOT EXISTS resolved_at   TIMESTAMPTZ;
-- resolution_reason records why/how an error was resolved
ALTER TABLE app_errors ADD COLUMN IF NOT EXISTS resolved_reason TEXT
  CHECK (char_length(resolved_reason) <= 1000);

CREATE INDEX IF NOT EXISTS app_errors_level_idx ON app_errors(level);
