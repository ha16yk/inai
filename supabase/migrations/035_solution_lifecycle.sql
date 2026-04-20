-- ============================================================
-- 035_solution_lifecycle.sql
-- Complete solution lifecycle: assignments, project columns,
-- invoice columns, and developer RLS for projects
-- ============================================================

-- ── 1. solution_assignments table ───────────────────────────
CREATE TABLE IF NOT EXISTS solution_assignments (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  solution_id        UUID NOT NULL REFERENCES solutions(id) ON DELETE CASCADE,
  client_id          UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  project_id         UUID REFERENCES projects(id) ON DELETE SET NULL,
  billing_cycle      TEXT NOT NULL DEFAULT 'monthly'
                       CHECK (billing_cycle IN ('monthly', 'annual', 'one_time')),
  price_amd          INT  NOT NULL DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'paused', 'cancelled')),
  start_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  next_billing_date  DATE,
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sa_client_idx   ON solution_assignments(client_id);
CREATE INDEX IF NOT EXISTS sa_solution_idx ON solution_assignments(solution_id);
CREATE INDEX IF NOT EXISTS sa_status_idx   ON solution_assignments(status);

CREATE TRIGGER solution_assignments_updated_at
  BEFORE UPDATE ON solution_assignments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE solution_assignments ENABLE ROW LEVEL SECURITY;

-- Admin: full access
CREATE POLICY "sa_admin_all" ON solution_assignments FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- Client: read own assignments
CREATE POLICY "sa_client_read" ON solution_assignments FOR SELECT
  USING (client_id = auth.uid());

-- ── 2. projects: add missing columns ────────────────────────
ALTER TABLE projects ADD COLUMN IF NOT EXISTS developer_id  UUID REFERENCES profiles(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS assignment_id  UUID REFERENCES solution_assignments(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS deadline       DATE;

CREATE INDEX IF NOT EXISTS projects_developer_idx   ON projects(developer_id);
CREATE INDEX IF NOT EXISTS projects_assignment_idx  ON projects(assignment_id);

-- Developer RLS: read projects assigned to them
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'projects_developer_read' AND tablename = 'projects'
  ) THEN
    CREATE POLICY "projects_developer_read" ON projects FOR SELECT
      USING (developer_id = auth.uid());
  END IF;
END $$;

-- Developer RLS: update stage on their assigned projects
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'projects_developer_update' AND tablename = 'projects'
  ) THEN
    CREATE POLICY "projects_developer_update" ON projects FOR UPDATE
      USING (developer_id = auth.uid())
      WITH CHECK (developer_id = auth.uid());
  END IF;
END $$;

-- ── 3. invoices: add missing columns ────────────────────────
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS assignment_id  UUID REFERENCES solution_assignments(id) ON DELETE SET NULL;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS solution_name  TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS total_amd      INT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS period_start   DATE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS period_end     DATE;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pdf_url        TEXT;

CREATE INDEX IF NOT EXISTS invoices_assignment_idx ON invoices(assignment_id);

-- Backfill total_amd from total, period dates from billing_period columns
UPDATE invoices SET total_amd = total WHERE total_amd IS NULL AND total IS NOT NULL;
UPDATE invoices SET period_start = billing_period_start WHERE period_start IS NULL AND billing_period_start IS NOT NULL;
UPDATE invoices SET period_end = billing_period_end WHERE period_end IS NULL AND billing_period_end IS NOT NULL;
UPDATE invoices SET pdf_url = invoice_pdf_url WHERE pdf_url IS NULL AND invoice_pdf_url IS NOT NULL;
