import { AdminSidebar } from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-bg-base">
      <AdminSidebar />
      <main className="flex-1 overflow-auto min-h-screen pt-14 md:pt-0">{children}</main>
    </div>
  );
}
