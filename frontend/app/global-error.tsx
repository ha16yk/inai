"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    fetch("/api/errors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "frontend",
        message: error?.message ?? "Unknown error",
        stack: error?.stack?.slice(0, 5000) ?? null,
        url: typeof window !== "undefined" ? window.location.href : null,
      }),
    }).catch(() => {});
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-[#080808] text-[#c8d4e0] font-mono antialiased flex items-center justify-center min-h-screen">
        <div className="border border-red-500/30 bg-red-500/5 p-8 max-w-md flex flex-col gap-4">
          <span className="text-[10px] text-red-400 uppercase tracking-widest">Application Error</span>
          <p className="text-sm text-[#7a8a9a]">{error?.message ?? "Something went wrong"}</p>
          <button
            onClick={reset}
            className="self-start text-[10px] uppercase tracking-widest px-4 py-2 border border-[#1a1a2e] text-[#7a8a9a] hover:text-white hover:border-[#7a8a9a] transition-colors"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
