-- ============================================================
-- 029_chat_schema.sql
-- Two schema fixes:
--   1. support_messages.content → nullable  (media messages have no text)
--   2. dev_messages: nullable content + media columns
-- ============================================================

-- ── support_messages ─────────────────────────────────────────

-- Drop the NOT NULL + length check so media-only messages can have content = NULL.
ALTER TABLE support_messages ALTER COLUMN content DROP NOT NULL;
ALTER TABLE support_messages DROP CONSTRAINT IF EXISTS support_messages_content_check;

-- Re-add length constraint as nullable-safe (only enforced when content is set)
ALTER TABLE support_messages
  ADD CONSTRAINT support_messages_content_length
  CHECK (content IS NULL OR char_length(content) <= 4000);

-- ── dev_messages ─────────────────────────────────────────────

-- Make content nullable so admin/developer can send media-only messages
ALTER TABLE dev_messages ALTER COLUMN content DROP NOT NULL;
ALTER TABLE dev_messages DROP CONSTRAINT IF EXISTS dev_messages_content_check;

ALTER TABLE dev_messages
  ADD CONSTRAINT dev_messages_content_length
  CHECK (content IS NULL OR char_length(content) <= 4000);

-- Media attachment columns (mirrors support_messages schema)
ALTER TABLE dev_messages
  ADD COLUMN IF NOT EXISTS media_url  TEXT
    CHECK (media_url IS NULL OR char_length(media_url) <= 1000);

ALTER TABLE dev_messages
  ADD COLUMN IF NOT EXISTS media_type TEXT
    CHECK (media_type IS NULL OR media_type IN ('image', 'file', 'video'));

CREATE INDEX IF NOT EXISTS dev_messages_created_idx ON dev_messages(created_at DESC);
