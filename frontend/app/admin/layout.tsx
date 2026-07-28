import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { requireAdminPage } from "@/lib/auth/require-role";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Server-side gate. Middleware also guards this prefix; this makes the
  // page independent of it, rather than trusting a single check.
  await requireAdminPage();

  return (
    <div className="flex min-h-screen bg-bg-base">
      <AdminSidebar />
      <main className="flex-1 overflow-auto min-h-screen pt-14 md:pt-0">{children}</main>
    </div>
  );
}
