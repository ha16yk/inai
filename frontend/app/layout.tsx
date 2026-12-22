import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, DM_Sans, Noto_Sans_Armenian } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { CustomCursor } from "@/components/ui/CustomCursor";
import { ToastProvider } from "@/components/ui/Toast";
import { ClientShell } from "@/components/layout/ClientShell";
import { Tracker } from "@/components/analytics/Tracker";
import { ErrorBoundary } from "@/components/errors/ErrorBoundary";
import { AssistantWidget } from "@/components/chat/AssistantWidget";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { LanguageProvider } from "@/lib/i18n";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { CsrfBootstrap } from "@/components/providers/CsrfBootstrap";
import { CreditReferral } from "@/components/auth/CreditReferral";

// Body font — clean, highly readable
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

// Armenian script font
const notoSansArmenian = Noto_Sans_Armenian({
  subsets: ["armenian"],
  variable: "--font-armenian",
  display: "swap",
  weight: ["400", "500", "600", "700", "800", "900"],
});

// Mono font — bracket labels, counters, coordinates
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "InAi — AI Solutions for Your Business",
    template: "%s | InAi",
  },
  description:
    "Browse our catalogue of ready-to-deploy AI solutions for Armenian and international businesses. Book a discovery call. Get built.",
  keywords: ["AI", "business automation", "CRM", "ERP", "AI agents", "Armenia", "artificial intelligence"],
  authors: [{ name: "InAi" }],
  creator: "InAi",
  openGraph: {
    type: "website",
    locale: "hy_AM",
    alternateLocale: ["en_US", "ru_RU"],
    url: "https://inai.am",
    siteName: "InAi",
    title: "InAi — AI Solutions for Your Business",
    description: "Browse our catalogue of ready-to-deploy AI solutions. Book a call. Get built.",
    images: [{ url: "https://inai.am/og-image.png", width: 1200, height: 630, alt: "InAi — AI Solutions" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "InAi — AI Solutions for Your Business",
    description: "Browse our catalogue of ready-to-deploy AI solutions. Book a call. Get built.",
    images: ["https://inai.am/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export const viewport: Viewport = {
  themeColor: "#080808",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="hy"
      className={`${dmSans.variable} ${jetbrainsMono.variable} ${notoSansArmenian.variable}`}
      suppressHydrationWarning
    >
      {/* Anti-FOUC: apply stored theme before first paint */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('inai_theme');if(t==='light')document.documentElement.setAttribute('data-theme','light');}catch(e){}})();`,
          }}
        />
        {/* Returning visitors must never see the intro overlay, not even for
            the frames before hydration — globals.css hides it off this flag. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(sessionStorage.getItem('inai_preloader_done')==='1')document.documentElement.setAttribute('data-preloader-done','');}catch(e){}})();`,
          }}
        />
        {/* Without JavaScript the overlay would cover the page forever, and
            scroll-reveal elements (inline opacity:0, animated in by JS) would
            stay invisible. The selectors match EXACTLY zero at a declaration
            boundary — a bare substring would also hit opacity:0.6 — and
            aria-hidden is excluded: cursor/decoration only.
            dangerouslySetInnerHTML is load-bearing: as a text child the
            renderer entity-escapes the quotes, which raw-text <style> never
            decodes (and Next's streaming renderer truncates there). */}
        <noscript>
          <style
            dangerouslySetInnerHTML={{
              __html: `[data-preloader-overlay]{display:none !important}[style="opacity:0"]:not([aria-hidden]),[style^="opacity:0;"]:not([aria-hidden]),[style*=";opacity:0;"]:not([aria-hidden]),[style$=";opacity:0"]:not([aria-hidden]){opacity:1 !important}`,
            }}
          />
        </noscript>
      </head>
      <body className="bg-bg-base text-text-primary font-body antialiased overflow-x-hidden">
        <CsrfBootstrap />
        <CreditReferral />
        <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <CustomCursor />
            <Suspense fallback={null}>
              <Tracker />
            </Suspense>
            <ErrorBoundary>
              <ClientShell>{children}</ClientShell>
            </ErrorBoundary>
            <AssistantWidget />
            <ChatWidget />
          </ToastProvider>
        </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
