import { withSentryConfig } from "@sentry/nextjs";

/** @type {import('next').NextConfig} */

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseParsed = supabaseUrl ? new URL(supabaseUrl) : null;
const supabaseHost = supabaseParsed ? supabaseParsed.host : "";

const isDev = process.env.NODE_ENV !== "production";

// Derive the Supabase origins from the configured URL rather than assuming
// https. A self-hosted/local stack is served over http on 127.0.0.1, and
// emitting https://127.0.0.1:54321 here silently blocks every auth and
// PostgREST call with a connect-src violation that surfaces as a generic
// "failed to fetch".
const supabaseOrigins = supabaseParsed
  ? [
      supabaseParsed.origin,
      `${supabaseParsed.protocol === "https:" ? "wss:" : "ws:"}//${supabaseHost}`,
    ]
  : [];

// Allow connections to Supabase.
const connectSrc = [
  "'self'",
  "https://*.supabase.co",
  "wss://*.supabase.co",
  ...supabaseOrigins,
  // Retell AI voice infrastructure. The Retell SDK connects to api.retellai.com
  // for the REST call, then opens a WebSocket to a LiveKit signaling server
  // (the URL is embedded in the access_token). Without LiveKit hosts in
  // connect-src the browser blocks the WS with "could not establish signal
  // connection: Failed to fetch".
  "https://api.retellai.com",
  "wss://*.retellai.com",
  "https://*.livekit.cloud",
  "wss://*.livekit.cloud",
  "https://*.retell-livekit.com",
  "wss://*.retell-livekit.com",
  "https://*.retellai.io",
  "wss://*.retellai.io",
  // Generic LiveKit infra (newer regions sometimes route here)
  "https://*.livekit.io",
  "wss://*.livekit.io",
  // Local Supabase CLI (supabase start) and local backend
  ...(isDev ? ["http://localhost:*", "ws://localhost:*"] : []),
].join(" ");

// Layer 24 — CSP: unsafe-eval only in dev (webpack HMR); unsafe-inline
// kept for Next.js inline style injection but stripped in future via nonce.
const ContentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' ${isDev ? "'unsafe-eval'" : ""} 'unsafe-inline'`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  // Storage objects are served from the Supabase origin, which is http for a
  // self-hosted/local stack — without it every chat attachment is blocked.
  `img-src 'self' data: blob: https: ${supabaseOrigins[0] ?? ""}`.trim(),
  // There was no media-src at all, so <video>/<audio> fell back to default-src
  // 'self' and every uploaded video was blocked.
  `media-src 'self' blob: ${supabaseOrigins[0] ?? ""}`.trim(),
  `connect-src ${connectSrc}`,
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "manifest-src 'self'",
  // upgrade-insecure-requests is deliberately NOT here. headers() is resolved
  // into routes-manifest.json at BUILD time, and a build cannot know whether
  // the artifact will be served over TLS — over plain http it rewrites every
  // in-app navigation to https:// (ERR_SSL_PROTOCOL_ERROR). middleware.ts
  // adds it per-request when the request actually arrived over https.
].join("; ");

const securityHeaders = [
  // Layer 24 — Content Security Policy
  { key: "Content-Security-Policy",        value: ContentSecurityPolicy },
  // Layer 7d — Type sniffing prevention
  { key: "X-Content-Type-Options",         value: "nosniff" },
  // Layer 7d — Clickjacking prevention
  { key: "X-Frame-Options",                value: "DENY" },
  // Layer 1 — HSTS is emitted by middleware.ts, not here. A build-time gate
  // would freeze the decision into the artifact: the same image serves
  // https://inai.am and a plain-http preview, and no runtime env var can
  // re-add a header that headers() already resolved away.
  // Layer 7d — Referrer control
  { key: "Referrer-Policy",                value: "strict-origin-when-cross-origin" },
  // Layer 7d — Permissions Policy: opt out of unused browser features
  // camera/microphone are `self`, not `*`: the Retell voice demo needs them on
  // our own origin, but `*` also grants them to any cross-origin iframe.
  { key: "Permissions-Policy",             value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  // Layer 7d — Disable DNS prefetching (avoids leaking visited hostnames)
  { key: "X-DNS-Prefetch-Control",         value: "off" },
  // Layer 7d — Legacy XSS filter
  { key: "X-XSS-Protection",              value: "1; mode=block" },
  // Layer 28 — Cross-Origin isolation headers
  { key: "Cross-Origin-Opener-Policy",     value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy",   value: "same-origin" },
  // The server fingerprint is removed by `poweredByHeader: false` below.
  // Emitting an empty X-Powered-By here was itself a fingerprint.
];

const nextConfig = {
  transpilePackages: ["retell-client-js-sdk", "@vladmandic/face-api"],

  // Hide the Next.js dev build indicator (the round black "N" button)
  devIndicators: false,

  // Layer 25 — Never expose source maps to end users
  productionBrowserSourceMaps: false,

  // Layer 29 — Strip x-powered-by header from all responses
  poweredByHeader: false,

  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },

  async redirects() {
    return [
      {
        source: "/solutions/smart-inventory-system",
        destination: "/solutions/inventory-management-system",
        permanent: true,
      },
    ];
  },

  // The catch-all `/api/:path*` fallback rewrite to the FastAPI backend was
  // removed with that backend. It forwarded every unmatched /api path to an
  // external origin and was the amplifier for the middleware matcher bypass:
  // a `.js`-suffixed path skipped middleware *and* got proxied.
};

// withSentryConfig installs the build-time plugin (source maps, tunnelling).
// Source-map upload is disabled unless an auth token is present, so a local
// build with no Sentry credentials is a clean no-op rather than a warning
// storm or a failed upload step.
export default withSentryConfig(nextConfig, {
  silent: true,
  webpack: { treeshake: { removeDebugLogging: true } },
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
