import { ClientAmbientParticles } from "@/components/3d/ClientWrappers";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/sections/HeroSection";
import { ProductCategoriesSection } from "@/components/sections/ProductCategoriesSection";
import { DataFlowSection } from "@/components/sections/DataFlowSection";
import { LiveDemoSection } from "@/components/sections/LiveDemoSection";
import { CatalogueError, listSolutions } from "@/lib/data/solutions.server";

export default async function Home() {
  let solutionCount: number | null = null;
  let categoryCounts: Record<string, number> | null = null;
  try {
    const rows = await listSolutions();
    solutionCount = rows.length;
    categoryCounts = {};
    for (const row of rows) {
      categoryCounts[row.category] = (categoryCounts[row.category] ?? 0) + 1;
    }
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
  }

  return (
    <>
      <ClientAmbientParticles count={70} opacity={0.5} />
      <Navbar />
      <main>
        <HeroSection solutionCount={solutionCount} />
        <ProductCategoriesSection counts={categoryCounts} />
        <DataFlowSection />
        <LiveDemoSection />
      </main>
      <Footer />
    </>
  );
}
