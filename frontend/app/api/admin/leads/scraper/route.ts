/**
 * POST /api/admin/leads/scraper
 *
 * Lead generation scraper — searches Google Places (and optionally Yandex / 2GIS)
 * for businesses matching a query + location, then analyses reviews for pain points
 * that InAi solutions can address.
 *
 * Required env var:  GOOGLE_PLACES_API_KEY
 * Optional env var:  SERPAPI_KEY  (enables full review text from SerpAPI)
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/require-admin";

// Layer 14 — In-process rate limit for the scraper (expensive external API calls).
// 10 scrapes per hour per admin user.
const _scraperLimits = new Map<string, { count: number; resetAt: number }>();

function scraperRateLimited(userId: string): boolean {
  const now = Date.now();
  const WINDOW = 3600_000; // 1 hour
  const LIMIT = 10;
  const rec = _scraperLimits.get(userId);
  if (!rec || now > rec.resetAt) {
    _scraperLimits.set(userId, { count: 1, resetAt: now + WINDOW });
    return false;
  }
  if (rec.count >= LIMIT) return true;
  rec.count += 1;
  return false;
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ScrapedBusiness {
  source: "google" | "yandex" | "2gis" | "tripadvisor";
  place_id: string;
  name: string;
  address: string;
  phone: string | null;
  website: string | null;
  rating: number | null;
  review_count: number | null;
  maps_url: string;
  pain_points: string[];
  pain_score: number;          // 0-100 — how urgently they need help
  sample_reviews: string[];
  category: string | null;
}

// ── Pain-point keyword lexicon ────────────────────────────────────────────────

const PAIN_LEXICON: { keywords: string[]; label: string; weight: number }[] = [
  {
    keywords: ["slow service", "slow staff", "waiting", "waited", "wait time", "long queue",
               "долго ждали", "медленно", "очередь", "սպասեցի", "կանգ", "dəhşət"],
    label: "Slow service",
    weight: 15,
  },
  {
    keywords: ["rude", "unprofessional", "impolite", "disrespectful", "ignorant", "ignored",
               "грубый", "хамство", "невежливый", "կոպիտ", "անպատկառ"],
    label: "Rude staff",
    weight: 20,
  },
  {
    keywords: ["customer service", "support", "no response", "didn't reply", "unanswered",
               "not helpful", "no help", "zero support",
               "служба поддержки", "не ответили", "обслуживание",
               "հաճախորդ", "աջակցություն"],
    label: "Poor customer support",
    weight: 25,
  },
  {
    keywords: ["lost order", "wrong order", "order missing", "delivery issue", "never arrived",
               "не доставили", "потерялся заказ", "wrong item",
               "պատվեր", "կորեց"],
    label: "Order / delivery issues",
    weight: 20,
  },
  {
    keywords: ["no automation", "manual", "paper", "old system", "outdated", "confusing system",
               "нет автоматизации", "устаревшая система", "ручной"],
    label: "Outdated processes",
    weight: 18,
  },
  {
    keywords: ["overcharged", "wrong price", "billing error", "hidden fee", "unexpected charge",
               "обманули", "неправильный счёт", "скрытые сборы"],
    label: "Billing / pricing issues",
    weight: 12,
  },
  {
    keywords: ["hard to reach", "can't contact", "phone busy", "no contact", "unreachable",
               "не дозвониться", "нет связи", "always busy", "phones don't work"],
    label: "Hard to contact",
    weight: 15,
  },
  {
    keywords: ["disorganized", "chaotic", "messy", "no system", "no process",
               "хаос", "беспорядок", "нет системы"],
    label: "Disorganized operations",
    weight: 18,
  },
];

function analysePainPoints(reviews: string[]): { labels: string[]; score: number } {
  const text = reviews.join(" ").toLowerCase();
  const found: { label: string; weight: number }[] = [];

  for (const entry of PAIN_LEXICON) {
    if (entry.keywords.some(kw => text.includes(kw.toLowerCase()))) {
      found.push({ label: entry.label, weight: entry.weight });
    }
  }

  const rawScore = found.reduce((s, e) => s + e.weight, 0);
  const score = Math.min(100, Math.round(rawScore * 1.2));
  return { labels: found.map(f => f.label), score };
}

// ── Google Places helpers ─────────────────────────────────────────────────────

interface GPlaceResult {
  place_id: string;
  name: string;
  formatted_address: string;
  rating?: number;
  user_ratings_total?: number;
  types?: string[];
  formatted_phone_number?: string;
  website?: string;
  url?: string;
  reviews?: Array<{ text: string; rating: number; relative_time_description: string }>;
  geometry?: { location: { lat: number; lng: number } };
}

async function googleTextSearch(query: string, location: string, apiKey: string): Promise<GPlaceResult[]> {
  const url = new URL("https://maps.googleapis.com/maps/api/place/textsearch/json");
  url.searchParams.set("query", `${query} in ${location}`);
  url.searchParams.set("key", apiKey);
  url.searchParams.set("language", "en");

  const res = await fetch(url.toString(), { next: { revalidate: 0 } });
  if (!res.ok) return [];
  const json = await res.json() as { results?: GPlaceResult[]; status?: string };
  if (json.status !== "OK" && json.status !== "ZERO_RESULTS") return [];
  return json.results ?? [];
}

async function googlePlaceDetails(placeId: string, apiKey: string): Promise<GPlaceResult | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/place/details/json");
  url.searchParams.set("place_id", placeId);
  url.searchParams.set("fields", "name,formatted_address,formatted_phone_number,website,rating,user_ratings_total,reviews,url,types");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("language", "en");
  url.searchParams.set("reviews_sort", "newest");

  const res = await fetch(url.toString(), { next: { revalidate: 0 } });
  if (!res.ok) return null;
  const json = await res.json() as { result?: GPlaceResult; status?: string };
  if (json.status !== "OK") return null;
  return json.result ?? null;
}

// ── Main handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Layer 14 — Rate limit scraper to 10 calls/hour per admin
  if (scraperRateLimited(guard.userId)) {
    return NextResponse.json(
      { error: "Scraper rate limit exceeded (10 searches/hour). Please wait before trying again." },
      { status: 429, headers: { "Retry-After": "3600" } },
    );
  }

  // Layer 18 — Enforce request body size limit (prevent oversized payloads)
  const contentLength = req.headers.get("content-length");
  if (contentLength && parseInt(contentLength, 10) > 1024) {
    return NextResponse.json({ error: "Request body too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }
  const query    = typeof body.query    === "string" ? body.query.trim().slice(0, 200)    : "";
  const location = typeof body.location === "string" ? body.location.trim().slice(0, 100) : "Yerevan, Armenia";
  const limit    = typeof body.limit    === "number" ? Math.min(body.limit, 20)           : 10;

  if (!query) return NextResponse.json({ error: "query is required" }, { status: 400 });

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      error: "GOOGLE_PLACES_API_KEY is not configured. Add it to your .env.local file.",
      setup_instructions: {
        step1: "Go to https://console.cloud.google.com",
        step2: "Enable 'Places API' and 'Maps JavaScript API'",
        step3: "Create an API key and add GOOGLE_PLACES_API_KEY=your_key to .env.local",
      },
    }, { status: 503 });
  }

  // Step 1: Text search for businesses
  const places = await googleTextSearch(query, location, apiKey);
  const slice  = places.slice(0, limit);

  // Step 2: Fetch details (with reviews) in parallel
  const detailed = await Promise.allSettled(
    slice.map(p => googlePlaceDetails(p.place_id, apiKey))
  );

  const results: ScrapedBusiness[] = [];

  for (let i = 0; i < slice.length; i++) {
    const base    = slice[i];
    const settled = detailed[i];
    const detail  = settled.status === "fulfilled" ? settled.value : null;

    const merged: GPlaceResult = detail ?? base;
    const reviews   = merged.reviews ?? [];
    const reviewTexts = reviews.map(r => r.text ?? "").filter(Boolean);

    const { labels, score } = analysePainPoints(reviewTexts);

    // Build a Maps URL
    const mapsUrl = merged.url
      ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(merged.name ?? "")}&query_place_id=${base.place_id}`;

    const primaryType = merged.types?.[0]?.replace(/_/g, " ") ?? null;

    results.push({
      source: "google",
      place_id: base.place_id,
      name: merged.name ?? base.name ?? "",
      address: merged.formatted_address ?? base.formatted_address ?? "",
      phone: merged.formatted_phone_number ?? null,
      website: merged.website ?? null,
      rating: merged.rating ?? base.rating ?? null,
      review_count: merged.user_ratings_total ?? base.user_ratings_total ?? null,
      maps_url: mapsUrl,
      pain_points: labels,
      pain_score: score,
      sample_reviews: reviewTexts.slice(0, 3),
      category: primaryType,
    });
  }

  // Sort by pain_score descending so hottest leads come first
  results.sort((a, b) => b.pain_score - a.pain_score);

  return NextResponse.json({ results, total: results.length, query, location });
}
