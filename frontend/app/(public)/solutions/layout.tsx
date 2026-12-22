import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CatalogueError, countPublishedSolutions } from "@/lib/data/solutions.server";

/**
 * The count is computed, never written down. It had drifted to four different
 * numbers across the site: 79 here, 73 on the roadmap, "34+" in the
 * dictionaries — and 6 actually rendered.
 */
export async function generateMetadata(): Promise<Metadata> {
  let count = 0;
  try {
    count = await countPublishedSolutions();
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
  }
  const phrase = count > 0
    ? `${count} production-ready AI solutions`
    : "production-ready AI solutions";
  const sentence = `${phrase[0].toUpperCase()}${phrase.slice(1)} for your business. Deploy in 2–8 weeks.`;

  return {
    title: "AI Solutions",
    description:
      `Browse ${phrase} across CRM, AI Agents, Automations, Computer Vision, ERP, and Analytics. Deploy in 2–8 weeks.`,
    openGraph: {
      title: "AI Solutions — InAi",
      description: sentence,
      url: "https://inai.am/solutions",
    },
    twitter: {
      title: "AI Solutions — InAi",
      description: sentence,
    },
  };
}

export default function SolutionsLayout({ children }: { children: ReactNode }) {
  return children;
}
