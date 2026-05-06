-- 045_pinned_solutions.sql
-- Allow clients to pin/favourite solution assignments

ALTER TABLE solution_assignments
  ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS sa_pinned_idx ON solution_assignments(client_id, pinned)
  WHERE pinned = TRUE;
