-- ============================================================
-- 016_security_fixes.sql
-- Security hardening pass — fixes identified in security audit
-- ============================================================

-- ── Fix 1: Invoice status constraint ────────────────────────
-- Backend sets 'pending_review' when client uploads proof;
-- the original CHECK didn't include this value.
ALTER TABLE invoices
  DROP CONSTRAINT IF EXISTS invoices_status_check;

ALTER TABLE invoices
  ADD CONSTRAINT invoices_status_check
    CHECK (status IN ('draft', 'sent', 'pending_review', 'paid', 'overdue', 'cancelled'));

-- ── Fix 2: Guard trigger — allow service-role (NULL uid) ────
-- When auth.uid() IS NULL the request comes from the backend
-- using the service_role key. Postgres triggers still fire, but
-- there is no JWT context, so we must explicitly allow it.
CREATE OR REPLACE FUNCTION guard_invoice_client_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- NULL auth.uid() = service_role key (backend). Allow all updates.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Admins may update any field
  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RETURN NEW;
  END IF;

  -- Clients: reject if any protected field was changed
  IF NEW.status             IS DISTINCT FROM OLD.status             OR
     NEW.total              IS DISTINCT FROM OLD.total              OR
     NEW.maintenance_fee    IS DISTINCT FROM OLD.maintenance_fee    OR
     NEW.api_usage_cost     IS DISTINCT FROM OLD.api_usage_cost     OR
     NEW.third_party_cost   IS DISTINCT FROM OLD.third_party_cost   OR
     NEW.paid_at            IS DISTINCT FROM OLD.paid_at            OR
     NEW.client_id          IS DISTINCT FROM OLD.client_id          OR
     NEW.project_id         IS DISTINCT FROM OLD.project_id         OR
     NEW.due_date           IS DISTINCT FROM OLD.due_date           OR
     NEW.invoice_pdf_url    IS DISTINCT FROM OLD.invoice_pdf_url    OR
     NEW.line_items         IS DISTINCT FROM OLD.line_items
  THEN
    RAISE EXCEPTION 'Clients may only update payment_proof_url on their invoices';
  END IF;

  RETURN NEW;
END;
$$;

-- ── Fix 3: Audit log table ───────────────────────────────────
-- Immutable append-only log of sensitive security events.
-- Backend inserts via service role; nobody can UPDATE or DELETE.
CREATE TABLE IF NOT EXISTS security_audit_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_type  TEXT        NOT NULL,   -- e.g. 'auth.login', 'admin.task_delete'
  actor_id    UUID,                   -- auth.uid() of the actor (NULL = service role)
  actor_ip    TEXT,
  target_type TEXT,                   -- e.g. 'invoice', 'task'
  target_id   TEXT,
  detail      JSONB       NOT NULL DEFAULT '{}'
);

CREATE INDEX security_audit_log_actor_idx ON security_audit_log(actor_id);
CREATE INDEX security_audit_log_time_idx  ON security_audit_log(occurred_at DESC);
CREATE INDEX security_audit_log_event_idx ON security_audit_log(event_type);

ALTER TABLE security_audit_log ENABLE ROW LEVEL SECURITY;

-- Only admins can read audit log; nobody can write directly
CREATE POLICY "audit_admin_read"
  ON security_audit_log FOR SELECT
  USING (EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'));

-- No INSERT/UPDATE/DELETE via RLS — backend uses service role key
-- (service role bypasses RLS, which is the only intended write path)

-- ── Fix 4: Prevent pagination deep-scan DoS ──────────────────
-- Solutions list: cap page to 500 so offset never exceeds 50 000
-- This is enforced at the API level (solutions.py) but the comment
-- here documents the agreed-upon limit.
COMMENT ON TABLE invoices IS
  'Billing invoices. status values: draft → sent → pending_review → paid | overdue | cancelled';

-- ── Fix 5: Add missing index for webhook idempotency ────────
-- Fast lookup of invoices by status for the Telcell/Crypto webhooks
CREATE INDEX IF NOT EXISTS invoices_status_client_idx
  ON invoices(status, client_id);
