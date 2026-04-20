"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminProjectsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/admin/solutions"); }, [router]);
  return (
    <div className="p-8 flex items-center justify-center h-64">
      <span className="font-mono text-xs text-text-muted tracking-widest">Redirecting to Solutions…</span>
    </div>
  );
}
