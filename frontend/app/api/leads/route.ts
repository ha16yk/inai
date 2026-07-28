import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { ratelimit } from "@/lib/rate-limit";
import {
  scoreLead,
  statusForScore,
  HOT_LEAD_THRESHOLD,
} from "@/lib/services/qualification.service";
import { hotLeadEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";

// Layer 5 — Input validation helpers
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeString(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  return value.trim().slice(0, maxLen) || null;
}

// Public endpoint — allows unauthenticated lead submissions (book-a-demo form)
export async function POST(req: NextRequest) {
  // Layer 18 — Body size limit (max 16 KB for a lead form submission)
  const cl = req.headers.get("content-length");
  if (cl && parseInt(cl, 10) > 16_384) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  // Layer 2 — Rate limit by IP before doing any work
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  if (!(await ratelimit("leads", ip, { limit: 10, windowSec: 3600 }))) {
    return new NextResponse("Too many requests", {
      status: 429,
      headers: { "Retry-After": "3600", "Content-Type": "text/plain" },
    });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Layer 5 — Validate and sanitize all inputs
  const name = sanitizeString(body.name, 120);
  const email = sanitizeString(body.email, 254);
  const company = sanitizeString(body.company, 120);
  const phone = sanitizeString(body.phone, 30);
  const message = sanitizeString(body.message, 2000);

  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Valid email is required" }, { status: 400 });
  }

  // Layer 5 — Honeypot field: bots fill this, humans don't
  if (body.website !== undefined && body.website !== "") {
    // Silently return success to not alert bots
    return NextResponse.json({ ok: true });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  // Layer 33 — Duplicate email guard: silently succeed to avoid email enumeration
  const { data: existing, error: existingErr } = await supabase
    .from("leads")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existingErr) return NextResponse.json({ error: existingErr.message }, { status: 500 });
  if (existing) {
    return NextResponse.json({ ok: true });
  }

  const { data: inserted, error } = await supabase.from("leads").insert({
    full_name: name,
    name,
    email,
    company,
    phone,
    message,
    source: "website",
    status: "new",
    qualification_score: null,
    follow_up_count: 0,
  }).select("id").single();

  if (error || !inserted) {
    return NextResponse.json({ error: "Submission failed" }, { status: 500 });
  }

  // Qualification runs after the response is sent. `after()` keeps the work
  // alive for the lifetime of the request rather than relying on a dangling
  // promise — the retired FastAPI version used asyncio.create_task and then
  // deleted its only reference, so the task could be garbage-collected
  // mid-flight.
  const leadId = inserted.id;
  after(async () => {
    try {
      const { data: lead, error: leadErr } = await supabase
        .from("leads")
        .select("industry, company_size, budget_range, problem_description, urgency, ai_experience")
        .eq("id", leadId)
        .maybeSingle();
      if (leadErr) { console.error("[leads] could not re-read lead:", leadErr.message); return; }
      if (!lead) return;

      const scored = await scoreLead(lead);
      if (!scored) return;

      await supabase
        .from("leads")
        .update({ qualification_score: scored.score, status: statusForScore(scored.score) })
        .eq("id", leadId);

      const adminEmail = process.env.ADMIN_EMAIL;
      if (scored.score >= HOT_LEAD_THRESHOLD && adminEmail) {
        const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
        await sendEmail({
          to:      adminEmail,
          subject: `Hot lead: ${name} (${scored.score}/10)`,
          html:    hotLeadEmail({
            name,
            email,
            score:    scored.score,
            problem:  lead.problem_description ?? "",
            summary:  scored.summary,
            leadsUrl: `${base}/admin/leads`,
          }),
        });
      }
    } catch (err) {
      // The lead is already saved; scoring is best-effort and must never
      // surface as a failed submission.
      console.error("[leads] qualification failed:", err);
    }
  });

  return NextResponse.json({ ok: true });
}
