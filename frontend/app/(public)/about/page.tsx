import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Card3D } from "@/components/ui/Card3D";

import { ClientFloatingOrb } from "@/components/3d/ClientWrappers";
import { CatalogueError, countPublishedSolutions } from "@/lib/data/solutions.server";

export const metadata: Metadata = {
  title: "About InAi",
  description: "InAi is an Armenian AI solutions company building ready-to-deploy AI products for businesses worldwide.",
};

export default async function AboutPage() {
  let solutionCount = "—";
  try {
    solutionCount = String(await countPublishedSolutions());
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
  }

  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 md:pt-16">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 mb-16">
            <div className="flex flex-col gap-4">
              <BracketLabel variant="default">About</BracketLabel>
              <h1 className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary">
                We Build AI So You Don&apos;t Have To
              </h1>
            </div>
            <div className="hidden lg:block shrink-0">
              <ClientFloatingOrb size={160} color="#a855f7" speed={0.7} />
            </div>
          </div>

          <div className="flex flex-col gap-10 font-body text-sm text-text-secondary leading-relaxed">
            <p className="text-base text-text-primary">
              InAi is an AI solutions company based in Yerevan, Armenia. We build, deploy, and maintain
              production-ready AI products for businesses that want the competitive advantage of AI
              without the overhead of building it in-house.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: "Founded", value: "2024", sub: "Yerevan, AM", accent: "#00d4d0" },
                { label: "Solutions", value: solutionCount, sub: "Ready to deploy", accent: "#a855f7" },
                { label: "Clients", value: "120+", sub: "Across 6 industries", accent: "#34d399" },
              ].map(({ label, value, sub, accent }) => (
                <Card3D key={label} accent={accent}>
                  <div className="flex flex-col gap-1 p-6 border border-bg-border">
                    <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{label}</span>
                    <span className="font-mono text-3xl font-black text-text-primary">{value}</span>
                    <span className="font-mono text-[10px] text-text-muted">{sub}</span>
                  </div>
                </Card3D>
              ))}
            </div>

            <p>
              Our catalog covers CRM systems, AI agents, workflow automations, computer vision,
              ERP solutions, and data analytics — each pre-built and battle-tested so clients
              go live in weeks, not months.
            </p>

            <p>
              We work with retail, healthcare, logistics, finance, real estate, and hospitality
              businesses across Armenia, Russia, and international markets.
            </p>

            <div className="border-t border-bg-border pt-8">
              <div className="font-mono text-[10px] text-text-muted tracking-widest leading-relaxed">
                <div>40.1872° N, 44.5152° E</div>
                <div>YEREVAN, ARMENIA</div>
                <div className="mt-2">hello@inai.am</div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
