/**
 * Shared input validation utilities for Next.js API routes.
 *
 * Layer 18 — Server-side input validation. All user-supplied data must be
 * validated before being used in DB queries, emails, or external API calls.
 *
 * Uses a lightweight approach (no Zod dependency required) with clear
 * error messages and type-safe return values.
 */

import { NextResponse } from "next/server";

// ── Type helpers ─────────────────────────────────────────────────────────────

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; response: NextResponse };

// ── Validators ───────────────────────────────────────────────────────────────

/** Validate a UUID v4 string. */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Validate an ISO date string (YYYY-MM-DD). */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!ISO_DATE_RE.test(value)) return false;
  const d = new Date(value);
  return !isNaN(d.getTime()) && value === d.toISOString().slice(0, 10);
}

/** Validate and sanitize a plain text string. */
export function sanitizeString(
  value: unknown,
  { maxLength = 1000, required = false }: { maxLength?: number; required?: boolean } = {},
): string | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  if (typeof value !== "string") return null;
  return value.trim().slice(0, maxLength) || null;
}

/** Validate an email address. */
const EMAIL_RE = /^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/;

export function isEmail(value: unknown): value is string {
  return typeof value === "string" && EMAIL_RE.test(value) && value.length <= 254;
}

/** Validate a URL (must be https in production). */
export function isUrl(value: unknown, { allowHttp = false } = {}): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    if (url.protocol === "https:") return true;
    if (allowHttp && url.protocol === "http:") return true;
    return false;
  } catch {
    return false;
  }
}

/** Check enum membership. */
export function isEnum<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

// ── Response helpers ──────────────────────────────────────────────────────────

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function forbidden(message = "Forbidden"): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function notFound(message = "Not found"): NextResponse {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(message = "Internal server error"): NextResponse {
  return NextResponse.json({ error: message }, { status: 500 });
}

// ── Request body size guard ───────────────────────────────────────────────────

/**
 * Reject requests with Content-Length over `maxBytes`.
 * Returns a NextResponse error or null (OK to proceed).
 *
 * Layer 18: Prevents large payload DoS attacks on API routes.
 */
export function checkBodySize(req: { headers: { get(name: string): string | null } }, maxBytes: number): NextResponse | null {
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > maxBytes) {
    return NextResponse.json({ error: "Request body too large" }, { status: 413 });
  }
  return null;
}
