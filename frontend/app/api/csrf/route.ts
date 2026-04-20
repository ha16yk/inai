/**
 * GET /api/csrf — issue a CSRF token
 *
 * Call before any state-changing fetch (POST/PATCH/DELETE) from the browser:
 *   const { token } = await fetch("/api/csrf").then(r => r.json());
 *   fetch("/api/admin/something", {
 *     method: "POST",
 *     headers: { "x-csrf-token": token, "Content-Type": "application/json" },
 *     ...
 *   });
 */

import { handleCsrfTokenRequest } from "@/lib/security/csrf";

export const GET = handleCsrfTokenRequest;
