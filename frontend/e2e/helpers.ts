import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

/**
 * Shared plumbing for the signed-in e2e specs: environment, a service-role
 * user factory with cleanup, Mailpit access, and UI sign-in.
 *
 * Everything talks to the LOCAL stack (supabase start); nothing here may ever
 * point at a remote project.
 */

function loadEnvLocal(): Record<string, string> {
  const out: Record<string, string> = {};
  let raw: string;
  try {
    raw = readFileSync(join(process.cwd(), ".env.local"), "utf8");
  } catch (err) {
    // Only a genuinely absent file (the CI case) may pass silently. A present
    // but unreadable file must stay loud — swallowing EACCES here would run
    // the suite with empty keys and fail somewhere misleading.
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return out;
    throw err;
  }
  for (const line of raw.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return out;
}

const env = loadEnvLocal();

// `||`, not `??`: an exported-but-empty variable (one failed command
// substitution away in CI) must fall through, not shadow a good .env.local.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
export const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";
export const MAILPIT_URL = "http://127.0.0.1:54324";

/**
 * These helpers mint admin accounts with a repo-known password and DELETE
 * users, so before any client is handed out, prove the target is the
 * throwaway CLI stack — not merely something on loopback, where a
 * port-forward can put production. The host must be loopback AND the key must
 * be issued by `supabase-demo`, the local CLI issuer; real project keys
 * (iss "supabase") are refused. Checked lazily so specs that never touch
 * Supabase still collect and run when this is misconfigured.
 */
function assertLocalStack(key: string, name: string): void {
  if (!key) throw new Error(`${name} is empty — set it in .env.local or export it`);
  let host: string;
  try {
    host = new URL(SUPABASE_URL).hostname;
  } catch {
    throw new Error(`unparseable NEXT_PUBLIC_SUPABASE_URL: ${SUPABASE_URL}`);
  }
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error(`e2e helpers refuse a non-loopback Supabase host: ${host}`);
  }
  let iss: unknown;
  try {
    iss = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).iss;
  } catch {
    // not a readable JWT — refused below
  }
  if (iss !== "supabase-demo") {
    throw new Error(
      `e2e helpers refuse ${name}: issuer ${JSON.stringify(iss ?? "unknown")} is not the local CLI stack ("supabase-demo")`,
    );
  }
}

export function serviceClient(): SupabaseClient {
  assertLocalStack(SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY");
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function anonClient(): SupabaseClient {
  assertLocalStack(ANON_KEY, "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  return createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const TEST_PASSWORD = "E2e-test-password-1!";

const createdUserIds: string[] = [];

/**
 * Create a confirmed user with the given profiles.role. The handle_new_user
 * trigger creates the profile row; the role is then promoted with the service
 * key — the same privilege an operator uses, so no app-side backdoor exists.
 */
export async function createUser(role: "client" | "developer" | "admin", label: string) {
  const db = serviceClient();
  const email = `e2e-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

  const { data, error } = await db.auth.admin.createUser({
    email,
    password: TEST_PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label}` },
  });
  if (error || !data.user) throw new Error(`createUser(${label}): ${error?.message}`);
  const id = data.user.id;
  createdUserIds.push(id);

  if (role !== "client") {
    const { error: roleErr } = await db.from("profiles").update({ role }).eq("id", id);
    if (roleErr) throw new Error(`promote ${label} to ${role}: ${roleErr.message}`);
  }
  return { id, email, password: TEST_PASSWORD };
}

/** Delete a user that was created through the UI (id unknown to the factory). */
export async function deleteUserByEmail(email: string) {
  const db = serviceClient();
  const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
  const user = data?.users.find((u) => u.email === email);
  if (user) await db.auth.admin.deleteUser(user.id).catch(() => {});
}

/** How old a stray e2e user must be before a later run sweeps it. */
const STALE_USER_MS = 60 * 60_000;

/**
 * Delete every user this worker created, plus any e2e user left behind by an
 * earlier run. The per-worker list is lost whenever a run dies abnormally — an
 * interrupted suite, a crashed worker — so without the sweep the local
 * database slowly fills with sessions that look real to anything auditing it.
 */
export async function cleanupUsers() {
  const db = serviceClient();
  for (const id of createdUserIds.splice(0)) {
    await db.auth.admin.deleteUser(id).catch(() => {
      // Best-effort: a leftover e2e user in a local database is annoying,
      // not dangerous, and must not fail the suite.
    });
  }

  try {
    const { data } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
    const cutoff = Date.now() - STALE_USER_MS;
    for (const user of data?.users ?? []) {
      // Only our own prefix, and only once it is too old to belong to a
      // concurrently running worker. Compare in the keep direction so an
      // unparseable created_at (NaN) skips the user instead of deleting it.
      if (!user.email?.startsWith("e2e-")) continue;
      if (!(Date.parse(user.created_at) <= cutoff)) continue;
      await db.auth.admin.deleteUser(user.id).catch(() => {});
    }
  } catch {
    // Sweeping is housekeeping; never fail a suite over it.
  }
}

/**
 * Sign in through the real UI — fill the form, press Enter, wait to land on
 * the role's home. Selectors are by input type on purpose: the form labels
 * are localized (default hy) and must stay assertable in any language.
 */
export async function signInViaUi(page: Page, email: string, password: string, expectedPath: RegExp) {
  await page.goto("/auth/signin");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('input[type="password"]').press("Enter");
  await page.waitForURL(expectedPath, { timeout: 15_000 });
}

interface MailpitMessageSummary {
  ID: string;
  To: { Address: string }[];
}

/**
 * Poll Mailpit for the newest message to `email` and return the GoTrue
 * confirmation link from its body.
 */
export async function confirmationLinkFor(email: string): Promise<string> {
  let messageId: string | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(
          `${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
        );
        if (!res.ok) return 0;
        const data = (await res.json()) as { messages: MailpitMessageSummary[] };
        messageId = data.messages?.[0]?.ID;
        return data.messages?.length ?? 0;
      },
      { message: `confirmation email for ${email} arrives in Mailpit`, timeout: 20_000 },
    )
    .toBeGreaterThan(0);

  const res = await fetch(`${MAILPIT_URL}/api/v1/message/${messageId}`);
  const body = (await res.json()) as { Text: string; HTML: string };
  const haystack = body.Text || body.HTML.replace(/&amp;/g, "&");
  const link = haystack.match(/https?:\/\/[^\s"'<>)]+\/auth\/v1\/verify[^\s"'<>)]*/)?.[0];
  if (!link) throw new Error(`no verify link in the email to ${email}`);
  return link;
}
