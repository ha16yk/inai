import type { MetadataRoute } from "next";
import { listSolutions } from "@/lib/data/solutions.server";
import { SOLUTIONS } from "@/lib/data/solutions";

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://inai.am";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/solutions`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE_URL}/industries`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE_URL}/pricing`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE_URL}/about`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE_URL}/book-demo`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE_URL}/roadmap`, lastModified: new Date(), changeFrequency: "weekly", priority: 0.5 },
    { url: `${BASE_URL}/privacy`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${BASE_URL}/terms`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];

  // The sitemap must only advertise URLs that actually render. The detail page
  // still resolves slugs from lib/data/solutions.ts, so listing every row in
  // the database here would publish ~67 URLs that 404 — the same class of bug
  // as the old version, which advertised whatever the backend returned while
  // the page rendered a different, shorter list.
  //
  // The database read is already wired up (lib/data/solutions.server.ts) and
  // intersected here, so the moment the detail page becomes DB-backed this
  // list widens on its own. See docs/db/REMAINING.md.
  const renderable = new Set(SOLUTIONS.map((s) => s.slug));
  const solutions = (await listSolutions()).filter((s) => renderable.has(s.slug));
  const solutionRoutes: MetadataRoute.Sitemap = solutions.map((s) => ({
    url: `${BASE_URL}/solutions/${s.slug}`,
    lastModified: s.updated_at ? new Date(s.updated_at) : new Date(),
    changeFrequency: "monthly" as const,
    priority: s.is_featured ? 0.85 : 0.7,
  }));

  return [...staticRoutes, ...solutionRoutes];
}
