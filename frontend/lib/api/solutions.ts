/**
 * Solutions API client — wraps the FastAPI /api/solutions endpoints.
 */

export interface SolutionListItem {
  id: string;
  slug: string;
  category: string;
  title_en: string;
  title_am: string;
  title_ru: string;
  short_desc_en: string;
  short_desc_am: string;
  short_desc_ru: string;
  industries: string[];
  complexity_rating: number;
  pricing_tier: string;
  pricing_from: number | null;
  demo_type: string;
  is_featured: boolean;
  is_published: boolean;
  roi_estimate: string | null;
}

export interface SolutionDetail extends SolutionListItem {
  long_desc_en: string | null;
  long_desc_am: string | null;
  long_desc_ru: string | null;
  pain_points: string[];
  features: string[];
}

export interface SolutionListResponse {
  items: SolutionListItem[];
  total: number;
  page: number;
  per_page: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function fetchSolutions(params: {
  category?: string;
  industry?: string;
  q?: string;
  page?: number;
  per_page?: number;
}): Promise<SolutionListResponse> {
  const url = new URL(`${API_BASE}/api/solutions`);
  if (params.category) url.searchParams.set("category", params.category);
  if (params.industry) url.searchParams.set("industry", params.industry);
  if (params.q) url.searchParams.set("q", params.q);
  if (params.page) url.searchParams.set("page", String(params.page));
  if (params.per_page) url.searchParams.set("per_page", String(params.per_page));

  const res = await fetch(url.toString(), { next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`Failed to fetch solutions: ${res.status}`);
  return res.json() as Promise<SolutionListResponse>;
}

export async function fetchSolution(slug: string): Promise<SolutionDetail> {
  const res = await fetch(`${API_BASE}/api/solutions/${slug}`, {
    next: { revalidate: 300 },
  });
  if (res.status === 404) throw new Error("Solution not found");
  if (!res.ok) throw new Error(`Failed to fetch solution: ${res.status}`);
  return res.json() as Promise<SolutionDetail>;
}
