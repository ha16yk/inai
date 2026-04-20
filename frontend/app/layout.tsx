import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, DM_Sans } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { CustomCursor } from "@/components/ui/CustomCursor";
import { ToastProvider } from "@/components/ui/Toast";
import { ClientShell } from "@/components/layout/ClientShell";
import { Tracker } from "@/components/analytics/Tracker";
import { ErrorBoundary } from "@/components/errors/ErrorBoundary";
import { AssistantWidget } from "@/components/chat/AssistantWidget";
import { ChatWidget } from "@/components/chat/ChatWidget";

// Body font — clean, highly readable
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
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
    "Browse 79 ready-to-deploy AI solutions for Armenian and international businesses. Book a discovery call. Get built.",
  keywords: ["AI", "business automation", "CRM", "ERP", "AI agents", "Armenia", "artificial intelligence"],
  authors: [{ name: "InAi" }],
  creator: "InAi",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://inai.am",
    siteName: "InAi",
    title: "InAi — AI Solutions for Your Business",
    description: "Browse 79 ready-to-deploy AI solutions. Book a call. Get built.",
  },
  twitter: {
    card: "summary_large_image",
    title: "InAi — AI Solutions for Your Business",
    description: "Browse 79 ready-to-deploy AI solutions. Book a call. Get built.",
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
      lang="en"
      className={`${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="bg-bg-base text-text-primary font-body antialiased overflow-x-hidden">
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
      </body>
    </html>
  );
}
