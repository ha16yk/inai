import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Chat attachments.
 *
 * The upload route used to return a one-hour signed URL, which the client then
 * posted back and the API stored verbatim in `media_url`. Nothing ever re-signed
 * it, so every attachment 404'd an hour after it was sent — permanently, for
 * everyone, including the sender.
 *
 * The fix is to persist the storage PATH and mint a fresh signed URL on every
 * read. `media_url` is still what goes over the wire to the client, so the
 * rendering components did not have to change.
 */

export const CHAT_MEDIA_BUCKET = "chat-media";

/** Signed URLs handed to the browser. Long enough to view a thread, short
 *  enough that a leaked URL is not a lasting grant. */
const SIGN_TTL_SECONDS = 60 * 60;

/**
 * The upload route writes `${user.id}/${filename}`, so ownership is simply the
 * first path segment. Without this check the API trusted the client to echo
 * back any string it liked, and would happily store — and later sign — a path
 * belonging to somebody else.
 */
export function isOwnedPath(path: string, userId: string): boolean {
  if (!path || path.includes("..") || path.startsWith("/")) return false;
  return path.split("/")[0] === userId;
}

/** A stored value is a legacy absolute URL rather than a path. */
function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

export interface MediaRow {
  media_url?: string | null;
  media_path?: string | null;
  [key: string]: unknown;
}

/**
 * Replace each row's `media_url` with a freshly signed URL for its stored path.
 * One round-trip for the whole page of messages rather than one per attachment.
 *
 * Rows whose stored value is already an absolute URL are passed through: those
 * are pre-migration rows, and while their URLs have long expired, silently
 * blanking them would hide the history rather than degrade it.
 */
export async function withSignedMedia<T extends MediaRow>(
  svc: SupabaseClient,
  rows: T[],
): Promise<T[]> {
  const paths = Array.from(
    new Set(
      rows
        .map((r) => r.media_path ?? null)
        .filter((p): p is string => typeof p === "string" && p.length > 0 && !isAbsoluteUrl(p)),
    ),
  );
  if (paths.length === 0) return rows;

  // Bucket name written as a literal, not via the constant: verify/schema/
  // check-refs.sh reads these statically and refuses to run when it finds a
  // .from() it cannot resolve, rather than reporting a false clean.
  const { data, error } = await svc.storage
    .from("chat-media")
    .createSignedUrls(paths, SIGN_TTL_SECONDS);

  if (error) {
    console.error("[chat-media] could not sign attachment paths:", error.message);
    return rows;
  }

  const byPath = new Map<string, string>();
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) byPath.set(entry.path, entry.signedUrl);
  }

  return rows.map((r) =>
    r.media_path && byPath.has(r.media_path)
      ? { ...r, media_url: byPath.get(r.media_path)! }
      : r,
  );
}
