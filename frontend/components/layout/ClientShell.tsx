"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname } from "next/navigation";
import { Preloader } from "@/components/animations/Preloader";
import { PageTransition } from "@/components/animations/PageTransition";

const SESSION_KEY = "inai_preloader_done";

// App routes where page transitions and preloader should be skipped entirely
function isAppRoute(pathname: string) {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/developer") ||
    pathname.startsWith("/auth")
  );
}

function markPreloaderSeen() {
  try {
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // Storage disabled: the intro will simply replay on the next full load.
  }
}

function preloaderAlreadySeen() {
  try {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  } catch {
    // Storage disabled: pretend it was seen so the overlay can never strand
    // the visitor behind a permanent intro.
    return true;
  }
}

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const contentRef = useRef<HTMLDivElement>(null);
  // Children always render — the preloader is an overlay ON TOP of the page,
  // so served HTML carries the full document (SEO, no-JS, honest e2e). The
  // initial state must match the server render exactly; sessionStorage is
  // only consulted after hydration (the head script hides the overlay via CSS
  // for returning visitors in the frames before that).
  const [showPreloader, setShowPreloader] = useState(!isAppRoute(pathname));

  useEffect(() => {
    const reportError = (msg: string, stack?: string) => {
      fetch("/api/errors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "frontend", message: msg.slice(0, 2000), stack: stack?.slice(0, 5000) ?? null, url: window.location.href }),
      }).catch(() => {});
    };

    const onError = (e: ErrorEvent) => reportError(e.message, e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => reportError(String(e.reason), (e.reason as Error)?.stack);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    if (preloaderAlreadySeen()) {
      setShowPreloader(false);
    }
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reaching an app route (a signin link, an auth redirect) while the intro is
  // still up counts as having seen it — otherwise showPreloader stays true for
  // the life of this component (it never remounts) and the full 3s curtain
  // replays over every later public page in the session.
  useEffect(() => {
    if (isAppRoute(pathname) && showPreloader) {
      markPreloaderSeen();
      setShowPreloader(false);
    }
  }, [pathname, showPreloader]);

  // While the curtain is up, the (fully rendered, invisible) page must not be
  // reachable: inert blocks focus, clicks and assistive tech. Applied
  // imperatively after hydration on purpose — declaring it in JSX would bake
  // inert into the served HTML and leave no-JS visitors with dead links.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (showPreloader) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [showPreloader]);

  const handleComplete = useCallback(() => {
    markPreloaderSeen();
    setShowPreloader(false);
  }, []);

  // App routes: render directly, no animation overhead
  if (isAppRoute(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      {showPreloader && <Preloader onComplete={handleComplete} />}
      <div ref={contentRef}>
        <PageTransition>{children}</PageTransition>
      </div>
    </>
  );
}
