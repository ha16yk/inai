/**
 * POST /api/admin/leads/scraper/save
 * Save a scraped business as a lead in the leads table.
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

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 8_192) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const name         = typeof body.name    === "string" ? body.name.trim().slice(0, 200)    : null;
  const company      = typeof body.company === "string" ? body.company.trim().slice(0, 200) : null;
  const email        = typeof body.email   === "string" ? body.email.trim().slice(0, 200)   : `scraped+${Date.now()}@noemail.inai.am`;
  const phone        = typeof body.phone   === "string" ? body.phone.trim()                 : null;
  const address      = typeof body.address === "string" ? body.address.trim()               : "";
  const source       = typeof body.source  === "string" ? body.source                       : "google";
  const notes        = typeof body.notes   === "string" ? body.notes.trim()                 : "";
  const pain_points  = Array.isArray(body.pain_points)  ? (body.pain_points as string[]).join(", ") : "";
  const maps_url     = typeof body.maps_url === "string" ? body.maps_url                    : "";
  const rating       = typeof body.rating  === "number"  ? body.rating                      : null;
  const review_count = typeof body.review_count === "number" ? body.review_count            : null;

  if (!name && !company) {
    return NextResponse.json({ error: "name or company is required" }, { status: 400 });
  }

  const problem_description = [
    pain_points ? `Pain points detected: ${pain_points}` : "",
    rating   != null ? `Rating: ${rating}/5 (${review_count ?? 0} reviews)` : "",
    maps_url ? `Source: ${source} — ${maps_url}` : "",
    address  ? `Address: ${address}` : "",
    notes    ? `Notes: ${notes}` : "",
  ].filter(Boolean).join("\n");

  const db = svc();
  const { data, error } = await db
    .from("leads")
    .insert({
      full_name: name ?? company ?? "Unknown",
      name: name ?? company ?? "Unknown",
      email,
      company: company ?? null,
      phone: phone ?? null,
      source,
      problem_description: problem_description.slice(0, 2000) || null,
      status: "new",
      notes: `Scraped from ${source}` + (notes ? `: ${notes}` : ""),
    })
    .select()
    .single();

  if (error) {
    // If email already exists, return existing lead
    if (error.code === "23505") {
      return NextResponse.json({ error: "Lead already exists" }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(data, { status: 201 });
}
