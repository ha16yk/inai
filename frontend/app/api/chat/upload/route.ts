/**
 * POST /api/chat/upload
 *
 * Uploads a file to the chat-media Supabase Storage bucket.
 * Returns the storage `path` — that is what callers must persist. The `url` is
 * a short-lived preview only; storing it is what made every attachment 404 an
 * hour after upload.
 * Requires authentication.
 */

import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { randomBytes } from "crypto";
import { ratelimit } from "@/lib/rate-limit";
import { verifySessionFromCookies } from "@/lib/auth/verify-session";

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

// Magic-byte signatures keyed by extension. A renamed .exe → .jpg fails here
// even if the extension whitelist passed. Plain text has no signature so we
// only allow it through if no NUL byte appears in the first kilobyte.
function startsWith(buf: Uint8Array, sig: number[], offset = 0): boolean {
  if (buf.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (buf[offset + i] !== sig[i]) return false;
  return true;
}

function magicMatches(ext: string, head: Uint8Array): boolean {
  switch (ext) {
    case "jpg":
    case "jpeg":
      return startsWith(head, [0xff, 0xd8, 0xff]);
    case "png":
      return startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "gif":
      return startsWith(head, [0x47, 0x49, 0x46, 0x38]); // GIF8
    case "webp":
      // RIFF....WEBP
      return startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8);
    case "mp4":
      // ....ftyp at byte offset 4
      return startsWith(head, [0x66, 0x74, 0x79, 0x70], 4);
    case "pdf":
      return startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "doc":
      // OLE compound (legacy .doc)
      return startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case "docx":
      // Zip container (PK\x03\x04)
      return startsWith(head, [0x50, 0x4b, 0x03, 0x04]);
    case "txt": {
      const sample = head.subarray(0, Math.min(head.length, 1024));
      for (const b of sample) if (b === 0x00) return false;
      return true;
    }
    default:
      return false;
  }
}

export async function POST(req: NextRequest) {
  const cookieStore = await cookies();

  // Fast path: verify the JWT locally; gotrue only handles the refreshable case.
  let userId = (await verifySessionFromCookies(cookieStore.getAll()))?.userId ?? null;

  if (!userId) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => cookieStore.getAll(), setAll: () => {} } },
    );

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
  }

  const user = { id: userId };

  // This endpoint accepts 10 MB per call and had no limit at all. Keyed on the
  // user id, which cannot be forged and does not collide behind NAT.
  if (!(await ratelimit("chat-upload", user.id, { limit: 20, windowSec: 3600 }))) {
    return NextResponse.json({ error: "Too many uploads" }, { status: 429 });
  }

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

  // Magic-byte validation — defense against extension spoofing.
  const head = new Uint8Array(buffer.slice(0, 1024));
  if (!magicMatches(rawExt, head)) {
    return NextResponse.json(
      { error: `File contents do not match .${rawExt} signature` },
      { status: 415 },
    );
  }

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

  // `path` is what the caller must post back and what gets persisted. The URL
  // below is short-lived and only for the optimistic preview before the message
  // is sent — storing it would recreate the expiring-attachment bug.
  const { data: signedData, error: signedDataErr } = await svc.storage
    .from("chat-media")
    .createSignedUrl(path, 300);
  if (signedDataErr) return NextResponse.json({ error: signedDataErr.message }, { status: 500 });

  return NextResponse.json({
    url: signedData?.signedUrl ?? null,
    path,
    // Return original name for display but not for storage path (which is randomized)
    name: file.name.slice(0, 200),
    media_type,
  });
}
