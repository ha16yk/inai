import { ClientAmbientParticles } from "@/components/3d/ClientWrappers";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { HeroSection } from "@/components/sections/HeroSection";
import { ProductCategoriesSection } from "@/components/sections/ProductCategoriesSection";
import { DataFlowSection } from "@/components/sections/DataFlowSection";
import { LiveDemoSection } from "@/components/sections/LiveDemoSection";

export default function Home() {
  return (
    <>
      <ClientAmbientParticles count={70} opacity={0.5} />
      <Navbar />
      <main>
        <HeroSection />
        <ProductCategoriesSection />
        <DataFlowSection />
        <LiveDemoSection />
      </main>
      <Footer />
    </>
  );
}
