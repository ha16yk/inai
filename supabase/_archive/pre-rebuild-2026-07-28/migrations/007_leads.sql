-- ============================================================
-- 007_leads.sql
-- Public booking leads from the book-demo form
-- ============================================================

CREATE TABLE leads (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name             TEXT NOT NULL,
  email                 TEXT NOT NULL,
  company               TEXT,
  industry              TEXT,
  company_size          TEXT,
  budget_range          TEXT,
  problem_description   TEXT,
  current_tools         TEXT,
  urgency               TEXT CHECK (urgency IN ('immediate', '1_3_months', '3_6_months', 'exploring')),
  ai_experience         TEXT CHECK (ai_experience IN ('none', 'some', 'experienced')),
  preferred_solution_id UUID REFERENCES solutions(id),
  preferred_language    TEXT DEFAULT 'en',

  -- Qualification output from the AI agent
  status                TEXT NOT NULL DEFAULT 'new'
                          CHECK (status IN ('new', 'contacted', 'qualified', 'converted', 'rejected')),
  qualification_score   INT  CHECK (qualification_score BETWEEN 1 AND 10),
  notes                 TEXT,

  -- Converted lead → client profile link
  converted_client_id   UUID REFERENCES profiles(id),

  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX leads_status_idx ON leads(status);
CREATE INDEX leads_email_idx  ON leads(email);

CREATE TRIGGER leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- RLS — leads are write-public (anyone can submit), read-admin-only
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "leads_public_insert"
  ON leads FOR INSERT
  WITH CHECK (TRUE);  -- public form submission

CREATE POLICY "leads_admin_all"
  ON leads FOR ALL
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
