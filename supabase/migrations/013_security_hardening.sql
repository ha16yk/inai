-- ============================================================
-- 013_security_hardening.sql
-- Restricts clients to only updating payment_proof_url on their
-- own invoices. Without this, the permissive RLS policy in
-- 005_billing.sql lets a client UPDATE status/total/paid_at.
-- ============================================================

CREATE OR REPLACE FUNCTION guard_invoice_client_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Admins may update any field
  IF EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RETURN NEW;
  END IF;

  -- Clients: reject if any protected field changed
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

CREATE TRIGGER invoices_client_field_guard
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION guard_invoice_client_update();
