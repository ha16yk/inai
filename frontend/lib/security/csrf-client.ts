/**
 * Client-side CSRF interceptor.
 *
 * Layer 33 — Auto-attaches the x-csrf-token header on every state-changing
 * fetch to /api/* without requiring per-call-site changes. Pairs with the
 * server-side double-submit verification in lib/security/csrf.ts and the
 * /api/* mutation guard in middleware.ts.
 *
 * Design:
 *   - On first install, fires a single GET /api/csrf to seed the cookie+token.
 *   - All subsequent /api/* POST/PATCH/PUT/DELETE await the cached token.
 *   - On 403 with a CSRF error, refetches the token and retries once.
 *   - Reads the cookie directly (server sets it httpOnly: false) so we never
 *     need a second fetch after a hard reload.
 */

const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";
const TOKEN_ENDPOINT = "/api/csrf";

let tokenPromise: Promise<string | null> | null = null;
let installed = false;

function readTokenCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp("(?:^|; )" + CSRF_COOKIE + "=([^;]+)"));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

async function fetchToken(originalFetch: typeof fetch): Promise<string | null> {
  try {
    const res = await originalFetch(TOKEN_ENDPOINT, { credentials: "same-origin" });
    if (!res.ok) return null;
    const json = (await res.json()) as { token?: string };
    return json?.token ?? readTokenCookie();
  } catch {
    return null;
  }
}

function getToken(originalFetch: typeof fetch, force = false): Promise<string | null> {
  if (!force) {
    const fromCookie = readTokenCookie();
    if (fromCookie) return Promise.resolve(fromCookie);
    if (tokenPromise) return tokenPromise;
  }
  tokenPromise = fetchToken(originalFetch).finally(() => {
    // Allow re-fetch on next force=true call
  });
  return tokenPromise;
}

function isApiMutation(input: RequestInfo | URL, init?: RequestInit): boolean {
  let url: string;
  let method: string;
  if (input instanceof Request) {
    url = input.url;
    method = input.method;
  } else {
    url = typeof input === "string" ? input : input.toString();
    method = (init?.method ?? "GET").toUpperCase();
  }
  // Match same-origin /api/* paths (also allow absolute URLs to same origin)
  let path = url;
  try {
    if (/^https?:\/\//i.test(url)) {
      const u = new URL(url);
      if (typeof location !== "undefined" && u.origin !== location.origin) return false;
      path = u.pathname;
    }
  } catch {
    return false;
  }
  if (!path.startsWith("/api/")) return false;
  // /api/csrf itself is the issuance endpoint — must not require a token
  if (path === TOKEN_ENDPOINT || path.startsWith(`${TOKEN_ENDPOINT}/`)) return false;
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
}

function attachHeader(init: RequestInit | undefined, token: string): RequestInit {
  const headers = new Headers(init?.headers);
  // Don't overwrite if a caller already set one explicitly.
  if (!headers.has(CSRF_HEADER)) headers.set(CSRF_HEADER, token);
  return { ...(init ?? {}), headers, credentials: init?.credentials ?? "same-origin" };
}

async function intercept(
  originalFetch: typeof fetch,
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (!isApiMutation(input, init)) return originalFetch(input, init);

  let token = await getToken(originalFetch);
  if (!token) {
    // Token unavailable; let the request go through and fail server-side
    // rather than hang the UI silently.
    return originalFetch(input, init);
  }

  const firstAttempt = await originalFetch(input, attachHeader(init, token));
  if (firstAttempt.status !== 403) return firstAttempt;

  // Inspect the body to decide whether this is a CSRF-specific 403.
  // Clone before reading so the original response is still consumable on retry.
  let isCsrfFailure = false;
  try {
    const clone = firstAttempt.clone();
    const text = await clone.text();
    isCsrfFailure = /csrf token (missing|invalid)/i.test(text);
  } catch {
    /* ignore */
  }
  if (!isCsrfFailure) return firstAttempt;

  // Refetch token and retry once
  token = await getToken(originalFetch, true);
  if (!token) return firstAttempt;
  return originalFetch(input, attachHeader(init, token));
}

export function installCsrfInterceptor(): void {
  if (typeof window === "undefined" || installed) return;
  installed = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
    intercept(originalFetch, input, init)) as typeof fetch;
  // Eagerly seed the token so the first user action doesn't pay the round-trip.
  void getToken(originalFetch);
}

// Self-install on import in the browser. Importing this module from any
// client component is enough to enable CSRF for the whole app.
if (typeof window !== "undefined") installCsrfInterceptor();
