import { createServerClient } from "@supabase/ssr";

/**
 * Server-side reader for the solutions catalogue.
 *
 * This is the single source of truth. Before it existed the catalogue lived in
 * four places at once: a 6-item static file that the public pages rendered, the
 * FastAPI backend that only the sitemap called, a Supabase table that only the
 * admin console wrote and nothing read, and hardcoded counts in page copy.
 */

export interface SolutionRow {
  id:                string;
  slug:              string;
  category:          string;
  title_en:          string;
  title_hy:          string | null;
  title_ru:          string | null;
  short_desc_en:     string;
  short_desc_hy:     string | null;
  short_desc_ru:     string | null;
  long_desc_en:      string | null;
  long_desc_hy:      string | null;
  long_desc_ru:      string | null;
  pain_points_en:    string[] | null;
  pain_points_hy:    string[] | null;
  pain_points_ru:    string[] | null;
  features_en:       string[] | null;
  features_hy:       string[] | null;
  features_ru:       string[] | null;
  industries:        string[] | null;
  complexity_rating: number | null;
  roi_estimate:      string | null;
  pricing_tier:      string | null;
  pricing_from:      number | null;
  setup_days:        number | null;
  demo_type:         string | null;
  is_featured:       boolean;
  is_published:      boolean;
  updated_at:        string | null;
}

const SELECT_COLUMNS =
  "id, slug, category, title_en, title_hy, title_ru, short_desc_en, short_desc_hy, " +
  "short_desc_ru, long_desc_en, long_desc_hy, long_desc_ru, " +
  "pain_points_en, pain_points_hy, pain_points_ru, " +
  "features_en, features_hy, features_ru, industries, " +
  "complexity_rating, roi_estimate, pricing_tier, pricing_from, setup_days, " +
  "demo_type, is_featured, is_published, updated_at";

/**
 * Anon key on purpose: published solutions are public content and should be
 * readable under RLS. Using the service role here would hide a broken policy.
 */
function publicClient() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export class CatalogueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CatalogueError";
  }
}

export async function listSolutions(
  opts: { category?: string; publishedOnly?: boolean } = {},
): Promise<SolutionRow[]> {
  const { category, publishedOnly = true } = opts;
  let query = publicClient().from("solutions").select(SELECT_COLUMNS);
  if (publishedOnly) query = query.eq("is_published", true);
  if (category) query = query.eq("category", category);

  const { data, error } = await query.order("is_featured", { ascending: false }).order("slug");
  if (error) {
    console.error("[solutions] list failed:", error.message);
    throw new CatalogueError(error.message);
  }
  return (data ?? []) as unknown as SolutionRow[];
}

export async function getSolutionBySlug(slug: string): Promise<SolutionRow | null> {
  const { data, error } = await publicClient()
    .from("solutions")
    .select(SELECT_COLUMNS)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (error) {
    console.error("[solutions] lookup failed:", error.message);
    throw new CatalogueError(error.message);
  }
  return (data ?? null) as unknown as SolutionRow | null;
}

export async function countPublishedSolutions(): Promise<number> {
  const { count, error } = await publicClient()
    .from("solutions")
    .select("id", { count: "exact", head: true })
    .eq("is_published", true);
  if (error) {
    console.error("[solutions] count failed:", error.message);
    throw new CatalogueError(error.message);
  }
  return count ?? 0;
}
