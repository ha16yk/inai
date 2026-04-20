import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SolutionDetail } from "@/components/solutions/SolutionDetail";
import { getSolution, SOLUTIONS, CATEGORY_META, PRICING_LABELS } from "@/lib/data/solutions";

export function generateStaticParams() {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) return {};
  const cat = CATEGORY_META[s.category];
  return {
    title: `${s.title} — InAi`,
    description: s.short_desc,
    keywords: [s.title, cat.label, "AI solution", "Armenia", ...s.industries],
    openGraph: { title: s.title, description: s.short_desc, type: "website" },
  };
}

export default async function SolutionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = getSolution(slug);
  if (!s) notFound();

  const cat     = CATEGORY_META[s.category];
  const pricing = PRICING_LABELS[s.pricing_tier];

  // Similar: same category, different slug, up to 3
  const similar = SOLUTIONS
    .filter((x) => x.category === s.category && x.slug !== s.slug)
    .slice(0, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: s.title,
    description: s.long_desc,
    applicationCategory: cat.label,
    offers: { "@type": "Offer", price: pricing.price },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar />
      <main className="pt-24">
        <SolutionDetail solution={s} similar={similar} />
      </main>
      <Footer />
    </>
  );
}
