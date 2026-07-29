import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // Body size limit
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 4_096) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const { id: projectId } = await params;
  if (!UUID_RE.test(projectId)) {
    return NextResponse.json({ error: "Invalid project ID" }, { status: 400 });
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  // Local JWT verification, with gotrue kept only for an expired-but-refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  let body: { approved?: boolean; feedback?: string };
  try {
    body = await req.json() as { approved?: boolean; feedback?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { approved } = body;
  if (typeof approved !== "boolean") {
    return NextResponse.json({ error: "'approved' must be a boolean" }, { status: 400 });
  }
  // Sanitize feedback: strip to 500 chars max
  const feedback = typeof body.feedback === "string" ? body.feedback.trim().slice(0, 500) || undefined : undefined;

  // Only allow the owning client to approve their own project
  const { data: project, error: projectErr } = await supabase
    .from("projects")
    .select("id, stage, client_id")
    .eq("id", projectId)
    .eq("client_id", userId)
    .single();
  if (projectErr) return NextResponse.json({ error: projectErr.message }, { status: 500 });

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (project.stage !== "client_review") {
    return NextResponse.json({ error: "Project is not in client review stage" }, { status: 400 });
  }

  const newStage = approved ? "live" : "development";

  // RLS projects_client_approve policy requires is_approved IS NOT NULL
  // in the WITH CHECK clause, so this must be set on every approve call.
  const { error } = await supabase
    .from("projects")
    .update({
      stage: newStage,
      is_approved: approved,
      ...(feedback ? { stage_description: `Client feedback: ${feedback}` } : {}),
    })
    .eq("id", projectId);

  if (error) return NextResponse.json({ error: "Update failed" }, { status: 500 });

  return NextResponse.json({ ok: true, stage: newStage });
}
