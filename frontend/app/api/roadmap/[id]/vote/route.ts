/**
 * POST /api/roadmap/[id]/vote
 *
 * Increments vote_count on a roadmap item. One vote per user session
 * (tracked via a voted_roadmap_ids cookie — not tamper-proof, but good enough
 * for a public roadmap and avoids requiring auth).
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: itemId } = await params;

  // Validate itemId is a proper UUID before touching the database
  if (!UUID_RE.test(itemId)) {
    return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
  }

  const cookieStore = await cookies();

  // Check if this session already voted for this item
  const voted = (cookieStore.get("voted_roadmap_ids")?.value ?? "")
    .split(",")
    .filter(Boolean);

  if (voted.includes(itemId)) {
    return NextResponse.json({ error: "Already voted" }, { status: 409 });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  // Atomic increment via RPC (avoids race conditions)
  const { error } = await supabase.rpc("increment_roadmap_vote", { item_id: itemId });

  if (error) {
    // Fallback: direct update if RPC doesn't exist yet
    const { data: item } = await supabase
      .from("roadmap_items")
      .select("vote_count")
      .eq("id", itemId)
      .single();

    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });

    await supabase
      .from("roadmap_items")
      .update({ vote_count: (item.vote_count ?? 0) + 1 })
      .eq("id", itemId);
  }

  // Record vote in cookie (30 day expiry). Cap at 200 IDs to prevent cookie overflow.
  const nextVoted = [...voted, itemId].slice(-200);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    "voted_roadmap_ids",
    nextVoted.join(","),
    { maxAge: 60 * 60 * 24 * 30, httpOnly: true, sameSite: "lax" },
  );
  return response;
}
