/**
 * POST /api/admin/leads/[id]/convert
 *
 * Converts a lead into a client + project in one atomic-ish operation:
 *   1. Creates a Supabase Auth user invite (or finds existing)
 *   2. Creates/updates the profiles row
 *   3. Creates a project record linked to the lead
 *   4. Marks the lead as converted
 *
 * Admin only.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/auth/require-admin";

async function svc() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id: leadId } = await params;
  if (!UUID_RE.test(leadId)) {
    return NextResponse.json({ error: "Invalid lead ID" }, { status: 400 });
  }

  let body: { solution_id?: string; project_name?: string };
  try {
    body = await req.json() as { solution_id?: string; project_name?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Validate optional UUIDs and sanitize strings
  if (body.solution_id && !UUID_RE.test(body.solution_id)) {
    return NextResponse.json({ error: "Invalid solution_id" }, { status: 400 });
  }
  if (body.project_name) {
    body.project_name = body.project_name.trim().slice(0, 200) || undefined;
  }

  const supabase = await svc();

  // 1. Fetch the lead
  const { data: lead, error: leadErr } = await supabase
    .from("leads")
    .select("id, email, full_name, name, company, industry, phone, status")
    .eq("id", leadId)
    .single();

  if (leadErr || !lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }
  if (lead.status === "converted") {
    return NextResponse.json({ error: "Lead already converted" }, { status: 409 });
  }

  // 2. Find or invite the user in Supabase Auth
  const { data: existingUsers } = await supabase.auth.admin.listUsers();
  const existingUser = existingUsers?.users?.find((u) => u.email === lead.email);

  let userId: string;

  if (existingUser) {
    userId = existingUser.id;
  } else {
    // Invite — sends a magic link email to the lead
    const { data: invited, error: inviteErr } = await supabase.auth.admin.inviteUserByEmail(
      lead.email,
      {
        data: {
          full_name: lead.full_name ?? lead.name ?? "",
          role: "client",
        },
      },
    );
    if (inviteErr || !invited.user) {
      return NextResponse.json({ error: `Failed to invite user: ${inviteErr?.message}` }, { status: 500 });
    }
    userId = invited.user.id;
  }

  // 3. Upsert profile (trigger creates it on invite, but may need updating)
  await supabase.from("profiles").upsert({
    id: userId,
    full_name: lead.full_name ?? lead.name ?? "",
    company_name: lead.company ?? null,
    industry: lead.industry ?? null,
    phone: lead.phone ?? null,
    role: "client",
    onboarding_complete: false,
  }, { onConflict: "id" });

  // 4. Create the project
  //    - solution_name is NOT NULL (003_projects.sql)
  //    - stage must be one of: development | testing | client_review | live | maintenance
  const projectName = body.project_name ?? `${lead.company ?? lead.full_name ?? "Client"} — AI Project`;
  const { data: project, error: projErr } = await supabase.from("projects").insert({
    client_id: userId,
    solution_id: body.solution_id ?? null,
    solution_name: projectName,
    stage: "development",
    stage_description: "Converted from lead.",
  }).select("id").single();

  if (projErr) {
    return NextResponse.json({ error: `Failed to create project: ${projErr.message}` }, { status: 500 });
  }

  // 5. Mark lead as converted and link to new client
  await supabase.from("leads").update({
    status: "converted",
    converted_client_id: userId,
  }).eq("id", leadId);

  return NextResponse.json({
    ok: true,
    client_id: userId,
    project_id: project.id,
    invited: !existingUser,
  });
}
