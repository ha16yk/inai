import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import {
  verifyAccessToken,
  verifySessionFromCookies,
  accessTokenFromCookies,
  __resetJwksCacheForTests,
} from "@/lib/auth/verify-session";

/**
 * verify-session replaces gotrue's server-side GET /user with a local HMAC
 * check on the auth hot path, so its rejection behavior IS the auth boundary.
 * Every test that matters here is a forgery attempt.
 */

const SECRET = "test-secret-that-is-at-least-32-chars-long!!";

function b64url(bytes: Uint8Array | string): string {
  const buf = typeof bytes === "string" ? Buffer.from(bytes) : Buffer.from(bytes);
  return buf.toString("base64url");
}

async function sign(header: object, payload: object, secret: string): Promise<string> {
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${b64url(new Uint8Array(sig))}`;
}

function claims(overrides: Record<string, unknown> = {}) {
  return {
    sub: "11111111-2222-3333-4444-555555555555",
    aud: "authenticated",
    role: "authenticated",
    email: "user@example.com",
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

const HEADER = { alg: "HS256", typ: "JWT" };

let envBefore: string | undefined;
beforeAll(() => {
  envBefore = process.env.SUPABASE_JWT_SECRET;
  process.env.SUPABASE_JWT_SECRET = SECRET;
});
afterAll(() => {
  process.env.SUPABASE_JWT_SECRET = envBefore;
});

describe("verifyAccessToken", () => {
  it("accepts a well-formed token signed with the right secret", async () => {
    const token = await sign(HEADER, claims(), SECRET);
    const v = await verifyAccessToken(token);
    expect(v).not.toBeNull();
    expect(v!.userId).toBe("11111111-2222-3333-4444-555555555555");
    expect(v!.email).toBe("user@example.com");
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await sign(HEADER, claims(), "attacker-controlled-secret-of-decent-len");
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("rejects a tampered payload with the original signature", async () => {
    const token = await sign(HEADER, claims(), SECRET);
    const [h, , s] = token.split(".");
    const forged = `${h}.${b64url(JSON.stringify(claims({ sub: "99999999-9999-9999-9999-999999999999" })))}.${s}`;
    expect(await verifyAccessToken(forged)).toBeNull();
  });

  it('rejects alg "none" even with an empty signature', async () => {
    const signingInput = `${b64url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64url(JSON.stringify(claims()))}`;
    expect(await verifyAccessToken(`${signingInput}.`)).toBeNull();
  });

  it("rejects an expired token", async () => {
    const token = await sign(HEADER, claims({ exp: Math.floor(Date.now() / 1000) - 120 }), SECRET);
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("tolerates small clock skew (within 30s)", async () => {
    const token = await sign(HEADER, claims({ exp: Math.floor(Date.now() / 1000) - 10 }), SECRET);
    expect(await verifyAccessToken(token)).not.toBeNull();
  });

  it('rejects a wrong audience (e.g. "anon")', async () => {
    const token = await sign(HEADER, claims({ aud: "anon" }), SECRET);
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("rejects a token without a subject", async () => {
    const token = await sign(HEADER, claims({ sub: undefined }), SECRET);
    expect(await verifyAccessToken(token)).toBeNull();
  });

  it("rejects garbage and empty inputs without throwing", async () => {
    expect(await verifyAccessToken(null)).toBeNull();
    expect(await verifyAccessToken("")).toBeNull();
    expect(await verifyAccessToken("not.a.jwt")).toBeNull();
    expect(await verifyAccessToken("a.b")).toBeNull();
  });

  it("rejects the publicly distributed anon/service_role keys", async () => {
    // These are real HS256 JWTs signed with the SAME secret and shipped to
    // every browser, so the signature check alone would pass them. They carry
    // no `sub` and no `aud: authenticated` — which is exactly why both checks
    // exist. Pasting the anon key into an auth cookie must not mint a session.
    const anonShaped = await sign(HEADER, { iss: "supabase", role: "anon", exp: Math.floor(Date.now() / 1000) + 3600 }, SECRET);
    const serviceShaped = await sign(HEADER, { iss: "supabase", role: "service_role", exp: Math.floor(Date.now() / 1000) + 3600 }, SECRET);
    expect(await verifyAccessToken(anonShaped)).toBeNull();
    expect(await verifyAccessToken(serviceShaped)).toBeNull();
  });

  it("returns null when the secret is not configured (never fails open)", async () => {
    const token = await sign(HEADER, claims(), SECRET);
    delete process.env.SUPABASE_JWT_SECRET;
    try {
      expect(await verifyAccessToken(token)).toBeNull();
    } finally {
      process.env.SUPABASE_JWT_SECRET = SECRET;
    }
  });
});

describe("verifyAccessToken — ES256 via JWKS (the local stack's actual scheme)", () => {
  let keyPair: CryptoKeyPair;
  let otherKeyPair: CryptoKeyPair;

  async function signES256(payload: object, kp: CryptoKeyPair): Promise<string> {
    const header = { alg: "ES256", typ: "JWT", kid: "e2e-kid" };
    const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
    const sig = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kp.privateKey,
      new TextEncoder().encode(signingInput),
    );
    return `${signingInput}.${b64url(new Uint8Array(sig))}`;
  }

  beforeAll(async () => {
    keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    otherKeyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) => {
        if (String(url).endsWith("/auth/v1/.well-known/jwks.json")) {
          return new Response(JSON.stringify({ keys: [{ ...jwk, kid: "e2e-kid" }] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        throw new Error(`unexpected fetch in test: ${url}`);
      }),
    );
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("accepts a valid ES256 token whose key is in the JWKS", async () => {
    const v = await verifyAccessToken(await signES256(claims(), keyPair));
    expect(v?.userId).toBe("11111111-2222-3333-4444-555555555555");
  });

  it("rejects an ES256 token signed by a different key with the same kid", async () => {
    expect(await verifyAccessToken(await signES256(claims(), otherKeyPair))).toBeNull();
  });

  it("rejects an expired ES256 token", async () => {
    const expired = claims({ exp: Math.floor(Date.now() / 1000) - 120 });
    expect(await verifyAccessToken(await signES256(expired, keyPair))).toBeNull();
  });
});

describe("JWKS fetching is not an amplification primitive", () => {
  let keyPair: CryptoKeyPair;
  let fetchCount: number;

  async function signWithKid(kid: string, kp: CryptoKeyPair): Promise<string> {
    const header = { alg: "ES256", typ: "JWT", kid };
    const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims()))}`;
    const sig = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      kp.privateKey,
      new TextEncoder().encode(signingInput),
    );
    return `${signingInput}.${b64url(new Uint8Array(sig))}`;
  }

  beforeAll(async () => {
    keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        fetchCount++;
        return new Response(JSON.stringify({ keys: [{ ...jwk, kid: "real-kid" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    __resetJwksCacheForTests();
    fetchCount = 0;
  });

  it("does NOT refetch the JWKS for every unknown-kid token", async () => {
    // Reachable with no session at all — any client can set an auth cookie —
    // so one crafted request must not become one outbound request to gotrue.
    for (let i = 0; i < 10; i++) {
      const token = await signWithKid(`forged-kid-${i}`, keyPair);
      expect(await verifyAccessToken(token)).toBeNull();
    }
    expect(fetchCount, "outbound JWKS fetches for 10 unknown-kid tokens").toBe(1);
  });

  it("serves repeated valid tokens from one cached fetch", async () => {
    for (let i = 0; i < 5; i++) {
      expect(await verifyAccessToken(await signWithKid("real-kid", keyPair))).not.toBeNull();
    }
    expect(fetchCount, "outbound JWKS fetches for 5 valid tokens").toBe(1);
  });

  it("does not amplify when the JWKS endpoint is failing", async () => {
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementationOnce(async () => {
      fetchCount++;
      return new Response("nope", { status: 503 });
    });
    for (let i = 0; i < 5; i++) {
      expect(await verifyAccessToken(await signWithKid("real-kid", keyPair))).toBeNull();
    }
    expect(fetchCount, "outbound fetches while JWKS is down").toBe(1);
  });
});

describe("accessTokenFromCookies", () => {
  function cookieFor(token: string) {
    const session = JSON.stringify({ access_token: token, token_type: "bearer" });
    return `base64-${Buffer.from(session).toString("base64url")}`;
  }

  it("reads the @supabase/ssr base64 cookie", () => {
    const value = cookieFor("the-token");
    expect(accessTokenFromCookies([{ name: "sb-127-auth-token", value }])).toBe("the-token");
  });

  it("reassembles chunked cookies in order", () => {
    const value = cookieFor("chunked-token");
    const mid = Math.floor(value.length / 2);
    const cookies = [
      // Deliberately out of order — the sort must fix it.
      { name: "sb-127-auth-token.1", value: value.slice(mid) },
      { name: "sb-127-auth-token.0", value: value.slice(0, mid) },
    ];
    expect(accessTokenFromCookies(cookies)).toBe("chunked-token");
  });

  it("ignores unrelated cookies and returns null when no auth cookie exists", () => {
    expect(accessTokenFromCookies([{ name: "csrf_token", value: "x" }])).toBeNull();
    expect(accessTokenFromCookies([])).toBeNull();
  });

  it("returns null on a corrupted cookie instead of throwing", () => {
    expect(accessTokenFromCookies([{ name: "sb-127-auth-token", value: "base64-!!!" }])).toBeNull();
  });
});

describe("verifySessionFromCookies", () => {
  it("verifies a real session end to end from the cookie jar", async () => {
    const token = await sign(HEADER, claims(), SECRET);
    const session = JSON.stringify({ access_token: token });
    const value = `base64-${Buffer.from(session).toString("base64url")}`;
    const v = await verifySessionFromCookies([{ name: "sb-abc-auth-token", value }]);
    expect(v?.userId).toBe("11111111-2222-3333-4444-555555555555");
  });
});
