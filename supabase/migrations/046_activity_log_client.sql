-- 046_activity_log_client.sql
-- Client-facing activity_log with RLS (separate from admin audit_log)

CREATE TABLE IF NOT EXISTS activity_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  entity_type TEXT,
  entity_id   UUID,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS al_client_idx ON activity_log(client_id, created_at DESC);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "al_client_read" ON activity_log
  FOR SELECT USING (client_id = auth.uid());

CREATE POLICY "al_admin_all" ON activity_log
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- Service role inserts (backend cron / API routes)
CREATE POLICY "al_service_insert" ON activity_log
  FOR INSERT WITH CHECK (true);

-- Enable realtime for live activity feed
ALTER PUBLICATION supabase_realtime ADD TABLE activity_log;
