/**
 * POST /api/chat/upload
 *
 * Uploads a file to the chat-media Supabase Storage bucket.
 * Returns the signed URL (valid 1 hour) for the uploaded file.
 * Requires authentication.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { randomBytes } from "crypto";

// Layer 18 — Strict whitelist of allowed file extensions and MIME types.
// Double-extensions (.php.jpg) are blocked because we only take the last segment.
const ALLOWED_EXTENSIONS: Record<string, { mime: string; mediaType: "image" | "file" | "video" }> = {
  jpg:  { mime: "image/jpeg",       mediaType: "image" },
  jpeg: { mime: "image/jpeg",       mediaType: "image" },
  png:  { mime: "image/png",        mediaType: "image" },
  gif:  { mime: "image/gif",        mediaType: "image" },
  webp: { mime: "image/webp",       mediaType: "image" },
  mp4:  { mime: "video/mp4",        mediaType: "video" },
  pdf:  { mime: "application/pdf",  mediaType: "file"  },
  doc:  { mime: "application/msword", mediaType: "file" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", mediaType: "file" },
  txt:  { mime: "text/plain",       mediaType: "file"  },
};

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "No file" }, { status: 400 });

  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File too large (max 10 MB)" }, { status: 413 });
  }

  // Layer 18 — Whitelist extension (last segment only, lowercased)
  const rawExt = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const allowed = ALLOWED_EXTENSIONS[rawExt];
  if (!allowed) {
    return NextResponse.json(
      { error: `File type .${rawExt} is not allowed. Allowed: ${Object.keys(ALLOWED_EXTENSIONS).join(", ")}` },
      { status: 415 },
    );
  }

  // Layer 18 — Sanitize filename: use a random name to prevent path injection
  const safeFilename = `${randomBytes(16).toString("hex")}.${rawExt}`;
  const path = `${user.id}/${safeFilename}`;
  const media_type = allowed.mediaType;
  const contentType = allowed.mime;

  const buffer = await file.arrayBuffer();

  // Use service role for upload to bypass RLS on storage
  const svc = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { cookies: { getAll: () => [], setAll: () => {} } },
  );

  const { error: uploadError } = await svc.storage
    .from("chat-media")
    .upload(path, buffer, { contentType, upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data: signedData } = await svc.storage
    .from("chat-media")
    .createSignedUrl(path, 3600);

  return NextResponse.json({
    url: signedData?.signedUrl ?? null,
    path,
    // Return original name for display but not for storage path (which is randomized)
    name: file.name.slice(0, 200),
    media_type,
  });
}
