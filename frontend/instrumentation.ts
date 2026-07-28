import * as Sentry from "@sentry/nextjs";

/**
 * @sentry/nextjs v10 loads its configuration ONLY through instrumentation
 * files. Without this, sentry.server.config.ts and sentry.edge.config.ts are
 * never imported by anything and Sentry reports nothing — which is exactly the
 * state this app was in: the SDK installed, the configs written with careful
 * scrubbing, and not one event ever sent.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError = Sentry.captureRequestError;
