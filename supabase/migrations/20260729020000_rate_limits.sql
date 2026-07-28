-- Durable rate limiting.
--
-- WHY POSTGRES AND NOT REDIS: middleware.ts runs on the Edge runtime, where a
-- TCP Redis client cannot be used at all — that is why the original code
-- reached for Upstash's REST client. Now that the stack is self-hosted, adding
-- a Redis container would give a limiter that works in route handlers but not
-- in middleware, splitting the implementation in two. PostgREST is reachable
-- over fetch from every runtime, so one implementation covers all of them.
--
-- The previous limiter kept counters in a per-process Map, which on a
-- serverless platform means each cold start begins with an empty table — a
-- rate limit that resets constantly is not a rate limit.

CREATE TABLE IF NOT EXISTS rate_limits (
  key        TEXT PRIMARY KEY,
  count      INTEGER     NOT NULL DEFAULT 0,
  reset_at   TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Sweeping expired rows is a range scan over this.
CREATE INDEX IF NOT EXISTS rate_limits_reset_at_idx ON rate_limits (reset_at);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies at all: only the service role touches this, and the service role
-- bypasses RLS. A policy here would be pure attack surface.

/**
 * Consume one slot. Returns TRUE when the caller is allowed to proceed.
 *
 * Fixed window rather than sliding: it is one statement, it cannot deadlock
 * under concurrency, and the 2x boundary burst it permits is acceptable for
 * what this protects. The atomicity matters more than the smoothing — the
 * old read-modify-write pattern lost increments under load.
 */
CREATE OR REPLACE FUNCTION public.rate_limit_hit(
  p_key        TEXT,
  p_limit      INTEGER,
  p_window_sec INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO rate_limits (key, count, reset_at, updated_at)
  VALUES (p_key, 1, NOW() + make_interval(secs => p_window_sec), NOW())
  ON CONFLICT (key) DO UPDATE
    SET count    = CASE WHEN rate_limits.reset_at < NOW() THEN 1
                        ELSE rate_limits.count + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at < NOW()
                        THEN NOW() + make_interval(secs => p_window_sec)
                        ELSE rate_limits.reset_at END,
        updated_at = NOW()
  RETURNING count INTO v_count;

  RETURN v_count <= p_limit;
END $$;

REVOKE ALL ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) TO service_role;

/** Housekeeping: drop windows that closed over an hour ago. */
CREATE OR REPLACE FUNCTION public.rate_limit_prune()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE v_deleted INTEGER;
BEGIN
  DELETE FROM rate_limits WHERE reset_at < NOW() - INTERVAL '1 hour';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END $$;

REVOKE ALL ON FUNCTION public.rate_limit_prune() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_prune() TO service_role;
