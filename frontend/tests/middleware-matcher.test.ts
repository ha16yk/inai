import { describe, it, expect } from "vitest";
import { config } from "@/middleware";

/**
 * The matcher decides whether middleware runs at all. When it excludes a path,
 * NOTHING below it runs: no suspicious-path check, no auth rate limit, no CSRF
 * verification, no session refresh, no admin role gate.
 *
 * The original pattern excluded `.*\.(svg|png|...|css|js)$` without scoping
 * that alternative under `_next/`, so appending `.js` to any route skipped the
 * entire middleware. These tests fail against that pattern.
 */

const matcher = config.matcher[0];

/**
 * Next compiles matcher entries as full-path patterns. Reproducing that here
 * is what makes the test meaningful — it exercises the real exported config
 * rather than a copy.
 */
function runsMiddleware(pathname: string): boolean {
  return new RegExp(`^${matcher}$`).test(pathname);
}

describe("middleware matcher", () => {
  it("runs on ordinary app and API routes", () => {
    for (const p of ["/", "/admin", "/dashboard", "/api/admin/users", "/api/leads"]) {
      expect(runsMiddleware(p), p).toBe(true);
    }
  });

  it("cannot be bypassed by appending a static-asset extension", () => {
    // Each of these binds to a real handler through an App Router dynamic
    // segment, with the suffix swallowed into the [id] param.
    const bypassAttempts = [
      "/api/admin/users/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.js",
      "/api/admin/solutions/x.css",
      "/api/admin/invoices/x.png",
      "/admin/settings.js",
      "/dashboard.svg",
    ];
    for (const p of bypassAttempts) {
      expect(runsMiddleware(p), `${p} must not skip middleware`).toBe(true);
    }
  });

  it("still skips Next's own static output", () => {
    for (const p of ["/_next/static/chunks/main.js", "/_next/image", "/favicon.ico"]) {
      expect(runsMiddleware(p), p).toBe(false);
    }
  });
});
