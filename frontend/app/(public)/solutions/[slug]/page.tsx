import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SolutionDetail } from "@/components/solutions/SolutionDetail";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSolutionBySlug, listSolutions } from "@/lib/data/solutions.server";
import { toSolution, categoryMeta, pricingMeta } from "@/lib/data/solution-meta";

// Revalidate rather than rebuild: the admin console edits this catalogue.
export const revalidate = 300;

export async function generateStaticParams() {
  // Tolerant on purpose. `next build` runs in CI with no database, and a throw
  // here would fail the build; dynamicParams (default true) then renders any
  // slug on demand, so nothing is lost.
  try {
    return (await listSolutions()).map((s) => ({ slug: s.slug }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const row = await getSolutionBySlug(slug);
  if (!row) return {};
  const s = toSolution(row);
  const cat = categoryMeta(s.category);
  return {
    title: `${s.title} — InAi`,
    description: s.short_desc,
    keywords: [s.title, cat.label, "AI solution", "Armenia", ...s.industries],
    openGraph: { title: s.title, description: s.short_desc, type: "website" },
  };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const row = await getSolutionBySlug(slug);
  if (!row) notFound();

  const s       = toSolution(row);
  const cat     = categoryMeta(s.category);
  const pricing = pricingMeta(s.pricing_tier);

  // Similar: same category, different slug, up to 3.
  const similar = (await listSolutions({ category: s.category }))
    .filter((x) => x.slug !== s.slug)
    .slice(0, 3)
    .map((x) => toSolution(x));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: s.title,
    description: s.long_desc || s.short_desc,
    applicationCategory: cat.label,
    offers: { "@type": "Offer", price: pricing.price },
  };

  return (
    <>
      {/* Escaped: this content is admin-editable now, and the CSP still allows
          'unsafe-inline' for scripts. A title containing </script> would
          otherwise be stored XSS on a public page. */}
      <JsonLd data={jsonLd} />
      <Navbar />
      <main className="pt-24">
        <SolutionDetail solution={s} similar={similar} />
      </main>
      <Footer />
    </>
  );
}
