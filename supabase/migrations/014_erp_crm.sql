-- ============================================================
-- 014_erp_crm.sql
-- ERP: products, orders, order_items
-- CRM: contacts, deals
-- Admin tasks: link to leads
-- ============================================================

-- ── ERP: Products ────────────────────────────────────────────
CREATE TABLE products (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT        NOT NULL CHECK (char_length(name) <= 200),
  description   TEXT        CHECK (char_length(description) <= 2000),
  sku           TEXT        UNIQUE,
  price_type    TEXT        NOT NULL DEFAULT 'fixed' CHECK (price_type IN ('fixed', 'custom')),
  base_price    NUMERIC(12,2),          -- null = ask for quote
  currency      TEXT        NOT NULL DEFAULT 'USD',
  category      TEXT,
  stock_qty     INTEGER     NOT NULL DEFAULT 0,
  active        BOOLEAN     NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX products_active_idx ON products(active);
CREATE INDEX products_category_idx ON products(category);

CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "products_admin_all" ON products FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── ERP: Orders ──────────────────────────────────────────────
CREATE TABLE orders (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number  TEXT        NOT NULL UNIQUE DEFAULT 'ORD-' || upper(substr(gen_random_uuid()::text, 1, 8)),
  lead_id       UUID        REFERENCES leads(id) ON DELETE SET NULL,
  client_name   TEXT        NOT NULL CHECK (char_length(client_name) <= 200),
  client_email  TEXT        NOT NULL,
  status        TEXT        NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','confirmed','in_production','shipped','delivered','cancelled')),
  total_amount  NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency      TEXT        NOT NULL DEFAULT 'USD',
  notes         TEXT        CHECK (char_length(notes) <= 2000),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX orders_status_idx ON orders(status);
CREATE INDEX orders_lead_id_idx ON orders(lead_id);

CREATE TRIGGER orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "orders_admin_all" ON orders FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── ERP: Order Items ─────────────────────────────────────────
CREATE TABLE order_items (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id    UUID        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id  UUID        REFERENCES products(id) ON DELETE SET NULL,
  name        TEXT        NOT NULL,        -- snapshot of product name
  qty         INTEGER     NOT NULL DEFAULT 1 CHECK (qty > 0),
  unit_price  NUMERIC(12,2) NOT NULL,
  total       NUMERIC(12,2) GENERATED ALWAYS AS (qty * unit_price) STORED,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX order_items_order_id_idx ON order_items(order_id);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "order_items_admin_all" ON order_items FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── CRM: Contacts ────────────────────────────────────────────
CREATE TABLE crm_contacts (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id     UUID        REFERENCES leads(id) ON DELETE SET NULL,
  name        TEXT        NOT NULL CHECK (char_length(name) <= 200),
  email       TEXT,
  phone       TEXT,
  company     TEXT,
  position    TEXT,
  tags        TEXT[]      NOT NULL DEFAULT '{}',
  notes       TEXT        CHECK (char_length(notes) <= 5000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX crm_contacts_lead_id_idx ON crm_contacts(lead_id);

CREATE TRIGGER crm_contacts_updated_at
  BEFORE UPDATE ON crm_contacts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE crm_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm_contacts_admin_all" ON crm_contacts FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── CRM: Deals ───────────────────────────────────────────────
CREATE TABLE crm_deals (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id  UUID        REFERENCES crm_contacts(id) ON DELETE SET NULL,
  lead_id     UUID        REFERENCES leads(id) ON DELETE SET NULL,
  title       TEXT        NOT NULL CHECK (char_length(title) <= 200),
  stage       TEXT        NOT NULL DEFAULT 'prospecting'
                CHECK (stage IN ('prospecting','qualification','proposal','negotiation','closed_won','closed_lost')),
  value       NUMERIC(12,2),
  currency    TEXT        NOT NULL DEFAULT 'USD',
  probability INTEGER     CHECK (probability BETWEEN 0 AND 100),
  expected_close DATE,
  notes       TEXT        CHECK (char_length(notes) <= 5000),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX crm_deals_stage_idx ON crm_deals(stage);
CREATE INDEX crm_deals_lead_id_idx ON crm_deals(lead_id);

CREATE TRIGGER crm_deals_updated_at
  BEFORE UPDATE ON crm_deals
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE crm_deals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm_deals_admin_all" ON crm_deals FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- ── Admin tasks: add lead_id link ─────────────────────────────
ALTER TABLE admin_tasks ADD COLUMN IF NOT EXISTS lead_id UUID REFERENCES leads(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS admin_tasks_lead_id_idx ON admin_tasks(lead_id);

-- ── Automation: workflow definitions ──────────────────────────
CREATE TABLE automation_workflows (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT        NOT NULL CHECK (char_length(name) <= 200),
  description TEXT        CHECK (char_length(description) <= 2000),
  trigger     TEXT        NOT NULL CHECK (trigger IN ('new_lead','lead_status_change','deal_stage_change','manual','schedule')),
  actions     JSONB       NOT NULL DEFAULT '[]',
  active      BOOLEAN     NOT NULL DEFAULT false,
  run_count   INTEGER     NOT NULL DEFAULT 0,
  last_run_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER automation_workflows_updated_at
  BEFORE UPDATE ON automation_workflows
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE automation_workflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "automation_workflows_admin_all" ON automation_workflows FOR ALL
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));
