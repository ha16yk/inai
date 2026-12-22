"use client";

import { useEffect } from "react";

/** Attributes a referral after password signup, once a session exists. */
export function CreditReferral() {
  useEffect(() => {
    if (!document.cookie.split("; ").some((c) => c.startsWith("inai_ref=") && c.length > "inai_ref=".length)) {
      return;
    }
    void fetch("/api/auth/credit-referral", { method: "POST" });
  }, []);
  return null;
}
