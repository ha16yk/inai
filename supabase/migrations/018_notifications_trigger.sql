-- Migration 018: Notifications table + project stage-change trigger
--
-- Creates a notifications table for client-facing alerts and a Postgres
-- trigger that auto-inserts a notification whenever a project moves to
-- a new stage.  The trigger runs as SECURITY DEFINER so it can bypass
-- RLS and write on behalf of any client.

-- ── Notifications table ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS notifications (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id   UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title       TEXT NOT NULL CHECK (char_length(title) <= 200),
    body        TEXT CHECK (char_length(body) <= 1000),
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS notifications_client_unread_idx
    ON notifications (client_id, is_read, created_at DESC)
    WHERE is_read = FALSE;

-- RLS: clients see only their own notifications; service role bypasses
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "clients_read_own_notifications" ON notifications
    FOR SELECT USING (auth.uid() = client_id);

CREATE POLICY "clients_mark_read" ON notifications
    FOR UPDATE USING (auth.uid() = client_id)
    WITH CHECK (auth.uid() = client_id);

-- ── Project stage-change trigger ─────────────────────────────────────────────

CREATE OR REPLACE FUNCTION notify_project_stage_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    stage_label TEXT;
BEGIN
    -- Only fire when stage actually changes
    IF OLD.stage IS NOT DISTINCT FROM NEW.stage THEN
        RETURN NEW;
    END IF;

    stage_label := replace(NEW.stage, '_', ' ');

    INSERT INTO notifications (client_id, title, body)
    VALUES (
        NEW.client_id,
        'Project update: ' || COALESCE(NEW.solution_name, 'Your project'),
        'Status moved to ' || initcap(stage_label) || '.'
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_stage_notification ON projects;

CREATE TRIGGER trg_project_stage_notification
    AFTER UPDATE OF stage ON projects
    FOR EACH ROW
    EXECUTE FUNCTION notify_project_stage_change();

-- ── Mark all notifications read (helper RPC for dashboard "mark all read") ──

CREATE OR REPLACE FUNCTION mark_notifications_read(p_client_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    UPDATE notifications
    SET is_read = TRUE
    WHERE client_id = p_client_id AND is_read = FALSE;
$$;
