-- Migration 019: Behavioural analytics
--
-- Tracks every page view, click, form interaction and custom event from
-- both authenticated and anonymous visitors.  A visitor_id (localStorage UUID)
-- persists across sessions; session_id (sessionStorage UUID) resets on close.
--
-- RLS: anyone can INSERT (anonymous tracking); only service-role can SELECT
-- (the Next.js API route uses the service role key to query for the admin panel).

CREATE TABLE analytics_events (
    id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    visitor_id  TEXT        NOT NULL,               -- persistent across sessions
    session_id  TEXT        NOT NULL,               -- resets when tab closes
    user_id     UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
    event       TEXT        NOT NULL CHECK (char_length(event) <= 80),
    page        TEXT        NOT NULL CHECK (char_length(page) <= 500),
    referrer    TEXT        CHECK (char_length(referrer) <= 500),
    properties  JSONB       NOT NULL DEFAULT '{}',
    device      TEXT        CHECK (device IN ('mobile','tablet','desktop')),
    screen_w    INT,
    browser     TEXT        CHECK (char_length(browser) <= 80),
    country     TEXT        CHECK (char_length(country) <= 2),
    utm_source  TEXT        CHECK (char_length(utm_source) <= 100),
    utm_medium  TEXT        CHECK (char_length(utm_medium) <= 100),
    utm_campaign TEXT       CHECK (char_length(utm_campaign) <= 100),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX analytics_events_session_idx   ON analytics_events (session_id, created_at DESC);
CREATE INDEX analytics_events_visitor_idx   ON analytics_events (visitor_id, created_at DESC);
CREATE INDEX analytics_events_event_ts_idx  ON analytics_events (event, created_at DESC);
CREATE INDEX analytics_events_page_idx      ON analytics_events (page, created_at DESC);
CREATE INDEX analytics_events_created_idx   ON analytics_events (created_at DESC);

-- RLS: public insert (anonymous users can write events), no public reads
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "public_insert_analytics" ON analytics_events
    FOR INSERT WITH CHECK (true);

-- Admins read via service-role only (bypasses RLS) — no explicit SELECT policy needed
-- The admin API route uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS entirely.
