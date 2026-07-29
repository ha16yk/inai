import { test, expect } from "@playwright/test";

/**
 * TLS-only headers are decided per request by middleware, not baked into the
 * build. A build-time gate once froze HSTS and upgrade-insecure-requests OUT
 * of the production artifact with no runtime way to restore them — and the
 * whole suite stayed green, because nothing asserted on headers.
 */

test("plain-http responses carry the always-on headers but no TLS-only ones", async ({ request }) => {
  const res = await request.get("/");
  const headers = res.headers();

  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["content-security-policy"], "CSP is present").toBeTruthy();

  // Over http these would break navigation (upgrade-insecure-requests) or be
  // ignored-at-best by the browser (HSTS).
  expect(headers["strict-transport-security"], "no HSTS over plain http").toBeUndefined();
  expect(headers["content-security-policy"]).not.toContain("upgrade-insecure-requests");
});

test("an https request gets HSTS and the mixed-content upgrade", async ({ request }) => {
  // x-forwarded-proto is what a TLS-terminating proxy sets. Forging it is
  // harmless: RFC 6797 requires browsers to ignore HSTS received over a
  // non-secure transport, so this only proves the server-side decision.
  const res = await request.get("/", { headers: { "x-forwarded-proto": "https" } });
  const headers = res.headers();

  expect(headers["strict-transport-security"], "HSTS on an https request").toContain(
    "max-age=31536000",
  );
  expect(headers["strict-transport-security"]).toContain("includeSubDomains");
  expect(
    headers["content-security-policy"],
    "mixed-content upgrade on an https request",
  ).toContain("upgrade-insecure-requests");
});
