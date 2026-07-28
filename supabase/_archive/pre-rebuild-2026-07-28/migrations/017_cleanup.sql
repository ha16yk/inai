-- ============================================================
-- 017_cleanup.sql
-- Remove premature tables that have no UI or API routes,
-- add roadmap vote RPC, and add lead qualification index.
-- ============================================================

-- ── Drop premature ERP/CRM/automation tables ─────────────────
-- These were created speculatively with no frontend or backend routes.
-- Drop in dependency order (child tables first).

DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS crm_deals CASCADE;
DROP TABLE IF EXISTS crm_contacts CASCADE;
DROP TABLE IF EXISTS automation_workflows CASCADE;

-- ── Roadmap: atomic vote increment RPC ───────────────────────
-- Called by POST /api/roadmap/[id]/vote to avoid race conditions.
CREATE OR REPLACE FUNCTION increment_roadmap_vote(item_id UUID)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE roadmap_items
  SET vote_count = COALESCE(vote_count, 0) + 1
  WHERE id = item_id;
$$;

-- ── Leads: index for qualification score queries ──────────────
-- Speeds up the sales agent's query for unbooked qualified leads.
CREATE INDEX IF NOT EXISTS leads_score_status_idx
  ON leads(qualification_score, status)
  WHERE qualification_score IS NOT NULL;

-- ── Leads: add missing columns used by the API ────────────────
-- The leads form sends name/company but the schema has full_name/company.
-- Add name column as alias if not present.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS name TEXT
  GENERATED ALWAYS AS (full_name) STORED;

-- ── Projects: ensure name column exists ──────────────────────
-- Referenced by admin conversion flow and project manager agent.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS solution_name TEXT;
