-- ============================================================
-- 031_app_errors_levels.sql
-- Add log levels to app_errors: info, warning, error.
-- Existing rows default to 'error' for backwards compatibility.
-- Also adds auto-resolve support via a resolved_at timestamp.
-- ============================================================

ALTER TABLE app_errors
  ADD COLUMN IF NOT EXISTS level TEXT NOT NULL DEFAULT 'error'
    CHECK (level IN ('info', 'warning', 'error'));

ALTER TABLE app_errors
  ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;

ALTER TABLE app_errors
  ADD COLUMN IF NOT EXISTS auto_resolved BOOLEAN NOT NULL DEFAULT FALSE;

-- Index for efficient level-based queries
CREATE INDEX IF NOT EXISTS app_errors_level_idx
  ON app_errors(level, resolved, created_at DESC);

-- Auto-resolve function: marks old info/warning logs as resolved
CREATE OR REPLACE FUNCTION auto_resolve_app_errors()
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- Auto-resolve info logs older than 1 hour
  UPDATE app_errors
  SET resolved = TRUE, auto_resolved = TRUE, resolved_at = NOW()
  WHERE resolved = FALSE
    AND level = 'info'
    AND created_at < NOW() - INTERVAL '1 hour';

  -- Auto-resolve warning logs older than 24 hours
  UPDATE app_errors
  SET resolved = TRUE, auto_resolved = TRUE, resolved_at = NOW()
  WHERE resolved = FALSE
    AND level = 'warning'
    AND created_at < NOW() - INTERVAL '24 hours';
END;
$$;
