"use client";

// Importing this module triggers self-install of the global fetch
// interceptor in lib/security/csrf-client.ts. The component itself is a
// no-op render — it only exists to anchor the import in the client bundle
// from app/layout.tsx so the interceptor runs before any user action.
import "@/lib/security/csrf-client";

export function CsrfBootstrap(): null {
  return null;
}
