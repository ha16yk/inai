import type { SolutionRow } from "@/lib/data/solutions.server";

/**
 * Presentation layer for the solutions catalogue.
 *
 * The catalogue itself lives in the database (lib/data/solutions.server.ts).
 * What lives here is only the styling and labelling that the database has no
 * business knowing about, plus the adapter from a database row to the shape the
 * existing presentation components expect.
 */

export type Category =
  | "crm" | "ai_agents" | "automations" | "computer_vision" | "erp" | "analytics";

/**
 * Two vocabularies ended up in the data: the hand-written entries used
 * starter/growth/enterprise, the seeded catalogue uses monthly/one_time/custom.
 * The schema CHECK allows both, so every one of them needs a label — a lookup
 * miss here renders as a crash on a public page.
 */
export type PricingTier =
  | "starter" | "growth" | "enterprise" | "monthly" | "one_time" | "custom";

export type Complexity = 1 | 2 | 3 | 4 | 5;

export interface Solution {
  slug:         string;
  category:     Category;
  title:        string;
  short_desc:   string;
  long_desc:    string;
  pain_points:  string[];
  features:     string[];
  industries:   string[];
  complexity:   Complexity;
  roi_estimate: string;
  pricing_tier: PricingTier;
  demo_type?:   string;
  featured?:    boolean;
}

export const CATEGORY_META: Record<Category, { label: string; accent: string; icon: string }> = {
  crm:              { label: "CRM Systems",       accent: "#00d4d0", icon: "◈" },
  ai_agents:        { label: "AI Agents",          accent: "#a855f7", icon: "◉" },
  automations:      { label: "Automations",        accent: "#34d399", icon: "◎" },
  computer_vision:  { label: "Computer Vision",   accent: "#60a5fa", icon: "◑" },
  erp:              { label: "ERP & Operations",   accent: "#fb923c", icon: "◐" },
  analytics:        { label: "Data & Analytics",   accent: "#f472b6", icon: "◌" },
};

export const PRICING_LABELS: Record<PricingTier, { label: string; price: string; color: string }> = {
  starter:    { label: "Starter",    price: "Custom",     color: "#34d399" },
  growth:     { label: "Growth",     price: "Custom",     color: "#00d4d0" },
  enterprise: { label: "Enterprise", price: "Custom",     color: "#a855f7" },
  monthly:    { label: "Monthly",    price: "Subscription", color: "#00d4d0" },
  one_time:   { label: "One-time",   price: "Fixed fee",  color: "#34d399" },
  custom:     { label: "Custom",     price: "On request", color: "#a855f7" },
};

/** Fallbacks so an unexpected value from the database degrades instead of throwing. */
const FALLBACK_CATEGORY: Category = "automations";
const FALLBACK_PRICING: PricingTier = "custom";

export function categoryMeta(category: string) {
  return CATEGORY_META[category as Category] ?? CATEGORY_META[FALLBACK_CATEGORY];
}

export function pricingMeta(tier: string | null) {
  return PRICING_LABELS[tier as PricingTier] ?? PRICING_LABELS[FALLBACK_PRICING];
}

/** Pick the field for the active language, never returning an empty string. */
function localised(en: string | null, hy: string | null, ru: string | null, lang: string): string {
  const chosen = lang === "hy" ? hy : lang === "ru" ? ru : en;
  return (chosen && chosen.trim()) || en || "";
}

function localisedList(
  en: string[] | null, hy: string[] | null, ru: string[] | null, lang: string,
): string[] {
  const chosen = lang === "hy" ? hy : lang === "ru" ? ru : en;
  return chosen && chosen.length ? chosen : (en ?? []);
}

/**
 * Database row -> the shape the presentation components already consume.
 * Keeping this adapter means the components did not have to be rewritten when
 * the catalogue moved out of a static file.
 */
export function toSolution(row: SolutionRow, lang: string = "en"): Solution {
  const complexity = Math.min(5, Math.max(1, row.complexity_rating ?? 3)) as Complexity;
  return {
    slug:         row.slug,
    category:     (row.category as Category) ?? FALLBACK_CATEGORY,
    title:        localised(row.title_en, row.title_hy, row.title_ru, lang),
    short_desc:   localised(row.short_desc_en, row.short_desc_hy, row.short_desc_ru, lang),
    long_desc:    localised(row.long_desc_en, row.long_desc_hy, row.long_desc_ru, lang),
    pain_points:  localisedList(row.pain_points_en, row.pain_points_hy, row.pain_points_ru, lang),
    features:     localisedList(row.features_en, row.features_hy, row.features_ru, lang),
    industries:   row.industries ?? [],
    complexity,
    roi_estimate: row.roi_estimate ?? "",
    pricing_tier: (row.pricing_tier as PricingTier) ?? FALLBACK_PRICING,
    demo_type:    row.demo_type ?? undefined,
    featured:     row.is_featured,
  };
}
