import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
  // Capture 10% of transactions for performance monitoring
  tracesSampleRate: 0.1,
  // Never send PII
  sendDefaultPii: false,
  // Only enable in production
  enabled: process.env.NODE_ENV === "production",
});
