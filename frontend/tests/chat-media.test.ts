import { describe, it, expect } from "vitest";
import { isOwnedPath } from "@/lib/storage/chat-media";

/**
 * Uploads are written to `${user.id}/${random}.${ext}`, so the first path
 * segment is the owner. Before this check, the API trusted the client to echo
 * back any media string it liked and stored it verbatim — which meant one user
 * could attach another user's file to their own message and have the server
 * sign it for them on read.
 */

const ALICE = "11111111-1111-1111-1111-111111111111";
const MALLORY = "22222222-2222-2222-2222-222222222222";

describe("isOwnedPath", () => {
  it("accepts a path under the caller's own prefix", () => {
    expect(isOwnedPath(`${ALICE}/abc123.png`, ALICE)).toBe(true);
  });

  it("rejects another user's prefix", () => {
    expect(isOwnedPath(`${ALICE}/abc123.png`, MALLORY)).toBe(false);
  });

  it("rejects traversal out of the prefix", () => {
    expect(isOwnedPath(`${MALLORY}/../${ALICE}/secret.png`, MALLORY)).toBe(false);
    expect(isOwnedPath(`../${ALICE}/secret.png`, MALLORY)).toBe(false);
  });

  it("rejects absolute paths and empty values", () => {
    expect(isOwnedPath(`/${MALLORY}/x.png`, MALLORY)).toBe(false);
    expect(isOwnedPath("", MALLORY)).toBe(false);
  });

  it("rejects a signed URL — storing one of those is the original bug", () => {
    const signed = `https://example.supabase.co/storage/v1/object/sign/chat-media/${MALLORY}/x.png?token=abc`;
    expect(isOwnedPath(signed, MALLORY)).toBe(false);
  });
});
