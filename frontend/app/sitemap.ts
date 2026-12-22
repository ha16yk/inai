import type { MetadataRoute } from "next";
import { CatalogueError, listSolutions } from "@/lib/data/solutions.server";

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

  // A database outage must not fail `next build` (CI has no database). The
  // public catalogue page renders the error; the sitemap just omits the URLs.
  let solutions: Awaited<ReturnType<typeof listSolutions>> = [];
  try {
    solutions = await listSolutions();
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
    console.error("[sitemap] catalogue unavailable:", err.message);
  }
  const solutionRoutes: MetadataRoute.Sitemap = solutions.map((s) => ({
    url: `${BASE_URL}/solutions/${s.slug}`,
    lastModified: s.updated_at ? new Date(s.updated_at) : new Date(),
    changeFrequency: "monthly" as const,
    priority: s.is_featured ? 0.85 : 0.7,
  }));

  return [...staticRoutes, ...solutionRoutes];
}
