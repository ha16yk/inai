import type { ReactNode } from "react";

import { ClientAmbientParticles } from "@/components/3d/ClientWrappers";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ClientAmbientParticles count={70} opacity={0.5} />
      {children}
    </>
  );
}
