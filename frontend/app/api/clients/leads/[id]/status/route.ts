import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";

// Layer 6 — Exhaustive list of valid lead statuses
const VALID_STATUSES = ["new", "contacted", "qualified", "converted", "rejected"] as const;
type LeadStatus = typeof VALID_STATUSES[number];

// Layer 4 — Admin authentication required
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 1_024) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id } = await params;

  // Layer 6 — Reject malformed IDs before hitting the database
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  let body: { status?: unknown };
  try {
    body = await req.json() as { status?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { status } = body;

  // Layer 6 — Validate status is a known enum value
  if (typeof status !== "string" || !(VALID_STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json(
      { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  const { error } = await supabase
    .from("leads")
    .update({ status: status as LeadStatus })
    .eq("id", id);

  if (error) return NextResponse.json({ error: "Failed to update status" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
