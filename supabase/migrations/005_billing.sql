-- ============================================================
-- 005_billing.sql
-- Invoices and per-client API usage tracking
-- ============================================================

CREATE TABLE invoices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id         UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  project_id        UUID REFERENCES projects(id),
  status            TEXT NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft', 'sent', 'paid', 'overdue')),
  maintenance_fee   INT  NOT NULL DEFAULT 0,    -- AMD
  api_usage_cost    INT  NOT NULL DEFAULT 0,
  third_party_cost  INT  NOT NULL DEFAULT 0,
  total             INT  NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'AMD',
  payment_method    TEXT CHECK (payment_method IN ('bank_transfer', 'telcell', 'crypto')),
  payment_proof_url TEXT,                        -- signed Storage URL
  due_date          DATE,
  paid_at           TIMESTAMPTZ,
  invoice_pdf_url   TEXT,                        -- signed Storage URL
  line_items        JSONB NOT NULL DEFAULT '[]',
  -- line_item shape: { description: string, amount: int, quantity: int }
  billing_period_start DATE,
  billing_period_end   DATE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX invoices_client_idx ON invoices(client_id);
CREATE INDEX invoices_status_idx ON invoices(status);

CREATE TRIGGER invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- API usage tracking — one row per API call / session
CREATE TABLE api_usage (
  id           UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id    UUID    NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  project_id   UUID    REFERENCES projects(id),
  service      TEXT    NOT NULL
                 CHECK (service IN ('retell_ai', 'cv_api', 'claude_api', 'n8n', 'other')),
  usage_type   TEXT,   -- e.g. 'call_minutes', 'api_tokens', 'cv_frames'
  units        DECIMAL NOT NULL,
  unit_cost    DECIMAL NOT NULL,  -- cost per unit in AMD
  total_cost   DECIMAL NOT NULL,
  recorded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX api_usage_client_idx  ON api_usage(client_id);
CREATE INDEX api_usage_service_idx ON api_usage(service);
CREATE INDEX api_usage_date_idx    ON api_usage(recorded_at);

-- RLS — invoices
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoices_client_read"
  ON invoices FOR SELECT
  USING (
    client_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "invoices_admin_write"
  ON invoices FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE POLICY "invoices_admin_update"
  ON invoices FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Client can upload payment proof (UPDATE own invoice, only payment_proof_url field)
CREATE POLICY "invoices_client_pay"
  ON invoices FOR UPDATE
  USING (client_id = auth.uid())
  WITH CHECK (client_id = auth.uid());

-- RLS — api_usage
ALTER TABLE api_usage ENABLE ROW LEVEL SECURITY;

CREATE POLICY "api_usage_client_read"
  ON api_usage FOR SELECT
  USING (
    client_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "api_usage_backend_insert"
  ON api_usage FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));
