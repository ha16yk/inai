/**
 * GET    /api/admin/solutions/[id]  — fetch single solution
 * PATCH  /api/admin/solutions/[id]  — update solution fields
 * DELETE /api/admin/solutions/[id]  — delete solution
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isUuid, badRequest } from "@/lib/security/validate";

const VALID_CATEGORIES   = ["crm", "ai_agents", "automations", "computer_vision", "erp", "analytics"];
const VALID_DEMO_TYPES   = ["voice", "crm", "cv", "automation", "erp", "analytics", ""];
const VALID_PRICING_TIERS = ["starter", "growth", "enterprise", "monthly", "one_time", "custom", ""];

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { data, error } = await svc()
    .from("solutions")
    .select("id, slug, category, title_en, title_hy, title_ru, short_desc_en, long_desc_en, roi_estimate, pricing_tier, pricing_from, demo_type, complexity_rating, industries, is_featured, is_published, created_at")
    .eq("id", id)
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: error.code === "PGRST116" ? 404 : 500 });
  return NextResponse.json(data);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const patch: Record<string, unknown> = {};

  if (typeof body.title_en === "string") {
    const v = body.title_en.trim();
    if (!v) return NextResponse.json({ error: "title_en cannot be empty" }, { status: 400 });
    patch.title_en = v;
  }
  if (typeof body.title_hy === "string") patch.title_hy = body.title_hy.trim();
  if (typeof body.title_ru === "string") patch.title_ru = body.title_ru.trim();

  if (typeof body.slug === "string") {
    const slug = body.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
    if (!slug) return NextResponse.json({ error: "slug cannot be empty" }, { status: 400 });
    patch.slug = slug;
  }

  if (typeof body.category === "string") {
    if (!VALID_CATEGORIES.includes(body.category))
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    patch.category = body.category;
  }

  if (typeof body.short_desc_en === "string") patch.short_desc_en = body.short_desc_en.trim();
  if (typeof body.long_desc_en  === "string") patch.long_desc_en  = body.long_desc_en.trim() || null;
  if (typeof body.roi_estimate  === "string") patch.roi_estimate  = body.roi_estimate.trim() || null;

  if (typeof body.pricing_tier === "string") {
    if (body.pricing_tier && !VALID_PRICING_TIERS.includes(body.pricing_tier))
      return NextResponse.json({ error: "Invalid pricing_tier" }, { status: 400 });
    patch.pricing_tier = body.pricing_tier || null;
  }

  if (typeof body.demo_type === "string") {
    const demoType = body.demo_type === "vision" ? "cv" : body.demo_type;
    if (demoType && !VALID_DEMO_TYPES.includes(demoType))
      return NextResponse.json({ error: "Invalid demo_type" }, { status: 400 });
    patch.demo_type = demoType || null;
  }

  if (typeof body.pricing_from === "number") patch.pricing_from = body.pricing_from > 0 ? Math.round(body.pricing_from) : null;
  if (body.pricing_from === null) patch.pricing_from = null;

  if (typeof body.complexity_rating === "number" && body.complexity_rating >= 1 && body.complexity_rating <= 5)
    patch.complexity_rating = Math.round(body.complexity_rating);

  if (Array.isArray(body.industries))
    patch.industries = body.industries.filter((s): s is string => typeof s === "string").slice(0, 20);

  if (typeof body.is_featured  === "boolean") patch.is_featured  = body.is_featured;
  if (typeof body.is_published === "boolean") patch.is_published = body.is_published;

  if (Object.keys(patch).length === 0)
    return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });

  const { data, error } = await svc().from("solutions").update(patch).eq("id", id).select().single();
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "A solution with this slug already exists" }, { status: 409 });
    if (error.code === "PGRST116") return NextResponse.json({ error: "Solution not found" }, { status: 404 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;

  // Reject a non-UUID id before it reaches PostgREST. Without this,

  // App Router happily binds ids like "<uuid>.js".

  if (!isUuid(id)) return badRequest("Invalid id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const { error } = await svc().from("solutions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return new NextResponse(null, { status: 204 });
}
