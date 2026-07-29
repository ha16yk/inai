/**
 * GET /api/developer/project-tasks?project_id=<uuid>
 * Returns tasks for a project assigned to the current developer.
 * Uses service-role for data queries to bypass RLS.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServerClient } from "@supabase/ssr";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function svc() {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );
}

export async function GET(req: NextRequest) {
  const cookieStore = await cookies();

  // Verify the JWT locally; only fall back to gotrue for a refreshable session.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  const db = svc();

  const { data: profile, error: profileErr } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profileErr) return NextResponse.json({ error: profileErr.message }, { status: 500 });

  if (!profile || !["developer", "admin"].includes(profile.role as string)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const projectId = req.nextUrl.searchParams.get("project_id");
  if (!projectId || !UUID_RE.test(projectId)) {
    return NextResponse.json({ error: "project_id required" }, { status: 400 });
  }

  const { data: project, error: projectErr } = await db
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("developer_id", user.id)
    .maybeSingle();
  if (projectErr) return NextResponse.json({ error: projectErr.message }, { status: 500 });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const { data, error } = await db
    .from("tasks")
    .select("id, project_id, title, description, status, priority, position, assigned_to, due_date, created_at")
    .eq("project_id", projectId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}
