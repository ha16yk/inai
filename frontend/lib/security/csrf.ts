/**
 * CSRF protection utilities for Next.js API routes.
 *
 * Layer 33 — Double-submit cookie pattern:
 *   1. Browser sends X-CSRF-Token header with a token stored in a cookie.
 *   2. The server verifies they match.
 *
 * This stops cross-site form submissions because a foreign origin cannot
 * read the cookie value to put it in the header.
 *
 * Usage in API routes (state-changing endpoints only — POST/PATCH/DELETE):
 *   import { verifyCsrfToken } from "@/lib/security/csrf";
 *   const csrfErr = verifyCsrfToken(request);
 *   if (csrfErr) return csrfErr;
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "crypto";

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";
const TOKEN_LENGTH = 32; // bytes → 64 hex chars

/**
 * Verify that the CSRF token in the request header matches the cookie.
 * Returns a NextResponse error if validation fails, or null if OK.
 */
export function verifyCsrfToken(request: NextRequest): NextResponse | null {
  // Skip CSRF check for same-site API calls (same-origin indicator)
  // Next.js server actions and API routes share the domain; cross-site
  // requests won't be able to read cookies due to SameSite policy.

  const headerToken = request.headers.get(CSRF_HEADER);
  const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;

  if (!headerToken || !cookieToken) {
    return NextResponse.json({ error: "CSRF token missing" }, { status: 403 });
  }

  // Constant-time comparison to prevent timing attacks
  if (!timingSafeEqual(headerToken, cookieToken)) {
    return NextResponse.json({ error: "CSRF token invalid" }, { status: 403 });
  }

  return null;
}

/** Generate a cryptographically random CSRF token. */
export function generateCsrfToken(): string {
  return randomBytes(TOKEN_LENGTH).toString("hex");
}

/**
 * GET /api/csrf — issue a CSRF token cookie + return the token.
 * Call this from the frontend before making state-changing requests.
 */
export async function handleCsrfTokenRequest(): Promise<NextResponse> {
  const token = generateCsrfToken();
  const cookieStore = await cookies();

  cookieStore.set(CSRF_COOKIE, token, {
    httpOnly: false,  // Must be readable by JS to put in header
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 3600, // 1 hour
  });

  return NextResponse.json({ token });
}

/** Timing-safe string comparison (prevents timing oracle attacks). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
