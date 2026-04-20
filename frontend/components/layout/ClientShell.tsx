"use client";

import { useState, useEffect } from "react";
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

export function ClientShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showPreloader, setShowPreloader] = useState(false);
  const [ready, setReady] = useState(false);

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

    // App routes: skip preloader entirely, render immediately
    if (isAppRoute(pathname)) {
      setReady(true);
      return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
    }
    if (sessionStorage.getItem(SESSION_KEY) === "1") {
      setReady(true);
    } else {
      setShowPreloader(true);
    }
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleComplete() {
    sessionStorage.setItem(SESSION_KEY, "1");
    setShowPreloader(false);
    setReady(true);
  }

  // App routes: render directly, no animation overhead
  if (isAppRoute(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      {showPreloader && <Preloader onComplete={handleComplete} />}
      {ready && <PageTransition>{children}</PageTransition>}
    </>
  );
}
