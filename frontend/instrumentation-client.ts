// Browser-side Sentry entrypoint.
// v10 loads client config from this file; sentry.client.config.ts no longer
// works under Turbopack, so its contents live here directly.
import * as Sentry from "@sentry/nextjs";

const SECRET_QUERY_RE = /([?&])(key|token|api_key|apikey|access_token|password|authorization|jwt|secret)=[^&#]*/gi;
const SECRET_HEADERS = ["authorization", "cookie", "set-cookie", "x-csrf-token", "x-internal-token"];

function scrub<T>(value: T): T {
  if (!value || typeof value !== "object") return value;
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (SECRET_HEADERS.includes(key.toLowerCase())) {
      obj[key] = "[redacted]";
    }
  }
  return value;
}

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  sendDefaultPii: false,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  beforeSend(event) {
    if (event.request) {
      if (event.request.headers) scrub(event.request.headers);
      if (event.request.cookies) event.request.cookies = "[redacted]" as unknown as typeof event.request.cookies;
      if (typeof event.request.url === "string") {
        event.request.url = event.request.url.replace(SECRET_QUERY_RE, "$1$2=[redacted]");
      }
      if (event.request.data) event.request.data = "[redacted]";
    }
    return event;
  },
});

// Router-transition instrumentation must be exported from this file in v10.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
