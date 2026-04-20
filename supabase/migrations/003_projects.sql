-- ============================================================
-- 003_projects.sql
-- Client projects with stage tracking
-- ============================================================

CREATE TABLE projects (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id             UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  solution_id           UUID REFERENCES solutions(id),
  solution_name         TEXT NOT NULL,
  stage                 TEXT NOT NULL DEFAULT 'development'
                          CHECK (stage IN (
                            'development', 'testing',
                            'client_review', 'live', 'maintenance'
                          )),
  stage_description     TEXT,
  stage_updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  estimated_completion  DATE,
  is_approved           BOOLEAN,
  notes                 TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX projects_client_idx ON projects(client_id);
CREATE INDEX projects_stage_idx  ON projects(stage);

CREATE TRIGGER projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- When stage changes, update stage_updated_at
CREATE OR REPLACE FUNCTION update_stage_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.stage <> OLD.stage THEN
    NEW.stage_updated_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER projects_stage_timestamp
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_stage_timestamp();

-- RLS
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "projects_client_own"
  ON projects FOR SELECT
  USING (
    client_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "projects_admin_insert"
  ON projects FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "projects_admin_update"
  ON projects FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Clients can approve/reject at client_review stage
CREATE POLICY "projects_client_approve"
  ON projects FOR UPDATE
  USING (
    client_id = auth.uid()
    AND stage = 'client_review'
  )
  WITH CHECK (
    client_id = auth.uid()
    AND (is_approved IS NOT NULL)
  );

CREATE POLICY "projects_admin_delete"
  ON projects FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
