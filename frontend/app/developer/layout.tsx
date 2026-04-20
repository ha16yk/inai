import type { Metadata } from "next";
import { DeveloperSidebar } from "@/components/developer/DeveloperSidebar";

export const metadata: Metadata = {
  title: { default: "Developer Panel", template: "%s | InAi Dev" },
};

export default function DeveloperLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-bg-base">
      <DeveloperSidebar />
      <main className="flex-1 overflow-auto min-h-screen pt-14 md:pt-0">{children}</main>
    </div>
  );
}
