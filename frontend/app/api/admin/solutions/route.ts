/**
 * GET  /api/admin/solutions  — list all solutions (incl. drafts) for admin
 * POST /api/admin/solutions  — create a new solution
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

const VALID_CATEGORIES = ["crm", "ai_agents", "automations", "computer_vision", "erp", "analytics"];
const VALID_DEMO_TYPES = ["voice", "crm", "cv", "automation", "erp", "analytics", ""];
const VALID_PRICING_TIERS = ["starter", "growth", "enterprise", "monthly", "one_time", "custom", ""];

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const db = svc();
  const { searchParams } = new URL(req.url);
  // Strip PostgREST filter metacharacters to prevent .or() injection
  const q = (searchParams.get("q") ?? "").replace(/[,()*\\%_]/g, "").slice(0, 100);

  let query = db
    .from("solutions")
    .select("id, slug, category, title_en, complexity_rating, pricing_from, is_featured, is_published, created_at")
    .order("is_featured", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (q) {
    query = query.or(`title_en.ilike.%${q}%,short_desc_en.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Layer 18 — Body size limit (max 64 KB for a solution with descriptions)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 65_536) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Invalid request body" }, { status: 400 }); }

  // Validate required fields
  const title_en = typeof body.title_en === "string" ? body.title_en.trim() : "";
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-") : "";
  const category = typeof body.category === "string" ? body.category : "";

  if (!title_en) return NextResponse.json({ error: "title_en is required" }, { status: 400 });
  if (!slug) return NextResponse.json({ error: "slug is required" }, { status: 400 });
  if (slug.length < 3) return NextResponse.json({ error: "slug must be at least 3 characters" }, { status: 400 });
  if (!VALID_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }

  const short_desc_en = typeof body.short_desc_en === "string" ? body.short_desc_en.trim() : "";
  if (!short_desc_en) return NextResponse.json({ error: "short_desc_en is required" }, { status: 400 });

  let demo_type = typeof body.demo_type === "string" ? body.demo_type : "";
  if (demo_type === "vision") demo_type = "cv";
  if (demo_type && !VALID_DEMO_TYPES.includes(demo_type)) {
    return NextResponse.json({ error: "Invalid demo_type" }, { status: 400 });
  }

  const pricing_tier = typeof body.pricing_tier === "string" ? body.pricing_tier : "";
  if (pricing_tier && !VALID_PRICING_TIERS.includes(pricing_tier)) {
    return NextResponse.json({ error: "Invalid pricing_tier" }, { status: 400 });
  }

  const record = {
    slug,
    category,
    title_en,
    title_hy: typeof body.title_hy === "string" ? body.title_hy.trim() : title_en,
    title_ru: typeof body.title_ru === "string" ? body.title_ru.trim() : title_en,
    short_desc_en,
    short_desc_hy: typeof body.short_desc_hy === "string" ? body.short_desc_hy.trim() : short_desc_en,
    short_desc_ru: typeof body.short_desc_ru === "string" ? body.short_desc_ru.trim() : short_desc_en,
    long_desc_en: typeof body.long_desc_en === "string" ? body.long_desc_en.trim() || null : null,
    long_desc_hy: null,
    long_desc_ru: null,
    industries: Array.isArray(body.industries) ? body.industries.filter((s): s is string => typeof s === "string").slice(0, 20) : [],
    complexity_rating: typeof body.complexity_rating === "number" && body.complexity_rating >= 1 && body.complexity_rating <= 5
      ? Math.round(body.complexity_rating) : 3,
    roi_estimate: typeof body.roi_estimate === "string" ? body.roi_estimate.trim() || null : null,
    pricing_tier: pricing_tier || null,
    pricing_from: typeof body.pricing_from === "number" && body.pricing_from > 0 ? Math.round(body.pricing_from) : null,
    demo_type: demo_type || null,
    is_featured: body.is_featured === true,
    is_published: body.is_published === true,
  };

  const db = svc();
  const { data, error } = await db.from("solutions").insert(record).select().single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "A solution with this slug already exists" }, { status: 409 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data, { status: 201 });
}
