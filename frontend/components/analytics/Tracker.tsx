"use client";

/**
 * Tracker — passive behavioural analytics collector.
 *
 * Auto-tracks:
 *   • pageview    — every route change
 *   • cta_click   — buttons/links with data-track attribute
 *   • scroll_50 / scroll_90 — scroll depth milestones
 *   • form_start  — first focus on any <input>/<textarea> inside a <form>
 *   • form_submit — any <form> submit event
 *   • sign_up     — on successful registration (dispatched manually)
 *   • outbound    — clicks on external links
 *
 * Mount once in root layout. Exported `track()` is available for custom events.
 */

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// ── Persistence helpers ───────────────────────────────────────────────────────

function getId(storageKey: string, storage: Storage): string {
  let id = storage.getItem(storageKey);
  if (!id) {
    id = crypto.randomUUID();
    storage.setItem(storageKey, id);
  }
  return id;
}

function getVisitorId(): string { return getId("inai_vid", localStorage); }
function getSessionId(): string { return getId("inai_sid", sessionStorage); }

// ── Core send function (exported for manual use) ─────────────────────────────

export async function track(
  event: string,
  properties: Record<string, unknown> = {},
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    await fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,   // survives page navigations
      body: JSON.stringify({
        visitor_id:   getVisitorId(),
        session_id:   getSessionId(),
        event,
        page:         window.location.pathname,
        referrer:     document.referrer || null,
        screen_w:     window.screen.width,
        utm_source:   params.get("utm_source"),
        utm_medium:   params.get("utm_medium"),
        utm_campaign: params.get("utm_campaign"),
        properties,
      }),
    });
  } catch {
    // Analytics must never crash the app
  }
}

// ── Component ─────────────────────────────────────────────────────────────────

export function Tracker() {
  const pathname       = usePathname();
  const searchParams   = useSearchParams();
  const scrollSent     = useRef<Set<number>>(new Set());
  const formStarted    = useRef<Set<string>>(new Set());

  // ── Pageview on every route change ───────────────────────────────────────────
  useEffect(() => {
    void track("pageview", {
      title: document.title,
      search: searchParams.toString() || null,
    });
    // Reset scroll milestones and form tracking for each new page
    scrollSent.current.clear();
    formStarted.current.clear();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // ── Scroll depth ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const milestones = [50, 90];

    function onScroll() {
      const scrolled = window.scrollY + window.innerHeight;
      const total    = document.documentElement.scrollHeight;
      const pct      = Math.round((scrolled / total) * 100);

      milestones.forEach((m) => {
        if (pct >= m && !scrollSent.current.has(m)) {
          scrollSent.current.add(m);
          void track(`scroll_${m}`, { page: pathname });
        }
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  // ── CTA clicks, form interactions, outbound links ────────────────────────────
  useEffect(() => {
    function onClick(e: MouseEvent) {
      const target = e.target as HTMLElement;

      // data-track="event_name" attribute
      const tracked = target.closest("[data-track]") as HTMLElement | null;
      if (tracked) {
        const eventName = tracked.dataset.track ?? "cta_click";
        const label     = tracked.dataset.trackLabel
          ?? tracked.getAttribute("aria-label")
          ?? (tracked as HTMLAnchorElement).innerText?.slice(0, 80)
          ?? null;
        void track(eventName, { label, href: (tracked as HTMLAnchorElement).href ?? null });
      }

      // Outbound links
      const link = target.closest("a") as HTMLAnchorElement | null;
      if (link?.href && !link.href.startsWith(window.location.origin) && !link.href.startsWith("/")) {
        void track("outbound_click", { href: link.href, text: link.innerText?.slice(0, 80) });
      }
    }

    function onFocusIn(e: FocusEvent) {
      const input = e.target as HTMLElement;
      if (!["INPUT", "TEXTAREA", "SELECT"].includes(input.tagName)) return;
      const form = input.closest("form");
      if (!form) return;

      const formId = form.id || form.getAttribute("data-track-form") || pathname;
      if (!formStarted.current.has(formId)) {
        formStarted.current.add(formId);
        void track("form_start", { form: formId, page: pathname });
      }
    }

    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement;
      const formId = form.id || form.getAttribute("data-track-form") || pathname;
      void track("form_submit", { form: formId, page: pathname });
    }

    document.addEventListener("click",   onClick);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("submit",  onSubmit);

    return () => {
      document.removeEventListener("click",   onClick);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("submit",  onSubmit);
    };
  }, [pathname]);

  return null; // purely behavioural — renders nothing
}
