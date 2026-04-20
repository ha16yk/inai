-- ============================================================
-- 009_audit.sql
-- Immutable audit log for every create/update/delete action
-- ============================================================

CREATE TABLE audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    UUID REFERENCES profiles(id),
  action      TEXT NOT NULL,        -- e.g. 'project.stage_changed', 'invoice.created'
  entity_type TEXT,                 -- e.g. 'project', 'invoice', 'solution'
  entity_id   UUID,
  old_value   JSONB,
  new_value   JSONB,
  ip_address  TEXT,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_log_actor_idx  ON audit_log(actor_id);
CREATE INDEX audit_log_entity_idx ON audit_log(entity_type, entity_id);
CREATE INDEX audit_log_date_idx   ON audit_log(created_at);

-- Audit log is append-only — no updates or deletes allowed
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_log_admin_read"
  ON audit_log FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  ));

-- Only the service role (backend) can insert — enforced by not granting INSERT to anon/authenticated
-- INSERT policy for backend service role is handled via service_role key bypass
