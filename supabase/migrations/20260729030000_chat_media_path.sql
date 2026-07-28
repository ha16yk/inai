-- Chat attachments: store the storage path, not an expiring URL.
--
-- The upload route returns a one-hour signed URL; the client posted it back and
-- the API stored it verbatim in media_url. Nothing ever re-signed it, so every
-- attachment stopped loading an hour after it was sent. `createSignedUrl`
-- appears exactly once in the whole codebase — there was no refresh path to
-- forget, it was never written.
--
-- media_url stays as a column so pre-existing rows keep whatever they had;
-- reads now prefer media_path and sign it fresh.

ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS media_path TEXT;
ALTER TABLE dev_messages     ADD COLUMN IF NOT EXISTS media_path TEXT;

COMMENT ON COLUMN support_messages.media_path IS
  'Storage key inside the chat-media bucket, e.g. "<uploader uuid>/<random>.png". Signed on read; never store a signed URL here.';
COMMENT ON COLUMN dev_messages.media_path IS
  'Storage key inside the chat-media bucket. Signed on read; never store a signed URL here.';

-- Backfill: rows written before this change hold a signed URL whose path is
-- recoverable from the object segment. Their signatures have long expired, but
-- recovering the path makes them signable again.
UPDATE support_messages
   SET media_path = substring(media_url from '/object/sign/chat-media/([^?]+)')
 WHERE media_path IS NULL
   AND media_url LIKE '%/object/sign/chat-media/%';

UPDATE dev_messages
   SET media_path = substring(media_url from '/object/sign/chat-media/([^?]+)')
 WHERE media_path IS NULL
   AND media_url LIKE '%/object/sign/chat-media/%';
