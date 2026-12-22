import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { requireAdmin } from "@/lib/auth/require-admin";
import { isUuid, badRequest } from "@/lib/security/validate";

/**
 * GET /api/admin/invoices/[id]/proof
 * The payment-proofs bucket is private. The invoice stores a path, and this
 * signs it for the admin who clicked "view".
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;
  if (!isUuid(id)) return badRequest("Invalid id");

  const db = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { data, error } = await db
    .from("invoices")
    .select("payment_proof_url")
    .eq("id", id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const stored = typeof data?.payment_proof_url === "string" ? data.payment_proof_url : "";
  if (!stored) return NextResponse.json({ error: "No proof" }, { status: 404 });

  const path = stored.replace(/^https?:\/\/[^/]+\/storage\/v1\/object\/public\/payment-proofs\//, "");
  if (path.startsWith("http://") || path.startsWith("https://") || path.includes("..")) {
    return NextResponse.json({ error: "Proof is not a storage path" }, { status: 404 });
  }

  const { data: signed, error: signErr } = await db.storage
    .from("payment-proofs")
    .createSignedUrl(path, 60 * 10);
  if (signErr || !signed?.signedUrl) {
    return NextResponse.json({ error: signErr?.message ?? "Could not sign proof" }, { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl);
}
