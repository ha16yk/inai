"use client";

import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useT } from "@/lib/i18n";

export default function NotFound() {
  const t = useT();
  return (
    <>
      <Navbar />
      <main className="min-h-screen flex items-center justify-center px-4 sm:px-6 py-16 md:py-32">
        <div className="max-w-lg w-full flex flex-col items-center gap-10 text-center">
          {/* Big 404 */}
          <div
            className="font-mono font-black leading-none select-none"
            style={{
              fontSize: "clamp(6rem, 20vw, 12rem)",
              color: "rgba(0,212,208,0.08)",
            }}
          >
            404
          </div>

          {/* Content */}
          <div className="flex flex-col items-center gap-4 -mt-8">
            <span className="font-mono text-[10px] tracking-[0.3em] text-cyan-primary uppercase">
              [ {t("notFound.label")} ]
            </span>
            <h1 className="font-display text-2xl font-black tracking-tight text-text-primary">
              {t("notFound.title")}
            </h1>
            <p className="font-body text-sm text-text-secondary leading-relaxed max-w-sm">
              {t("notFound.sub")}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="px-6 py-3 min-h-[44px] inline-flex items-center bg-cyan-primary text-bg-base font-mono text-xs tracking-widest uppercase hover:opacity-90 transition-opacity"
            >
              {t("notFound.backHome")}
            </Link>
            <Link
              href="/solutions"
              className="px-6 py-3 min-h-[44px] inline-flex items-center border border-bg-border text-text-secondary font-mono text-xs tracking-widest uppercase hover:border-cyan-primary/40 hover:text-text-primary transition-colors"
            >
              {t("notFound.browseSolutions")}
            </Link>
          </div>

          {/* Bottom accent */}
          <div className="font-mono text-[10px] text-text-muted tracking-widest">
            {t("notFound.tagline")}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
