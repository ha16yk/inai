import type { Metadata } from "next";
import { DeveloperSidebar } from "@/components/developer/DeveloperSidebar";
import { requireDeveloperPage } from "@/lib/auth/require-role";

export const metadata: Metadata = {
  title: { default: "Developer Panel", template: "%s | InAi Dev" },
};

export default async function DeveloperLayout({ children }: { children: React.ReactNode }) {
  // Server-side gate. Middleware also guards this prefix; this makes the
  // page independent of it, rather than trusting a single check.
  await requireDeveloperPage();

  return (
    <div className="flex min-h-screen bg-bg-base">
      <DeveloperSidebar />
      <main className="flex-1 overflow-auto min-h-screen pt-14 md:pt-0">{children}</main>
    </div>
  );
}
