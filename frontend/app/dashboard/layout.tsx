import { DashboardSidebar } from "@/components/layout/DashboardSidebar";
import { requireClientPage } from "@/lib/auth/require-role";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Server-side gate. Middleware also guards this prefix; this makes the
  // page independent of it, rather than trusting a single check.
  await requireClientPage();

  return (
    <div className="flex min-h-screen bg-bg-base">
      <DashboardSidebar />
      <main className="flex-1 overflow-auto pt-14 md:pt-0">{children}</main>
    </div>
  );
}
