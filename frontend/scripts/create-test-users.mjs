// Create (or reset) one known test account per role against the LOCAL stack.
// Usage: node scripts/create-test-users.mjs   (from frontend/, stack running)
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*?)\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);

const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url + "/")) {
  throw new Error(`refusing non-local Supabase URL: ${url}`);
}
const db = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PASSWORD = "Test-1234!";
const USERS = [
  ["admin@test.local", "admin"],
  ["developer@test.local", "developer"],
  ["client@test.local", "client"],
];

const { data: page, error: listErr } = await db.auth.admin.listUsers({ perPage: 200 });
if (listErr) throw listErr;

for (const [email, role] of USERS) {
  const existing = page.users.find((u) => u.email === email);
  if (existing) await db.auth.admin.deleteUser(existing.id);

  const { data: created, error } = await db.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `Test ${role[0].toUpperCase()}${role.slice(1)}` },
  });
  if (error) throw error;

  // The handle_new_user trigger has made the profile row (role "client");
  // promote it the same way an operator would — through the service key.
  const { error: roleErr } = await db.from("profiles").update({ role }).eq("id", created.user.id);
  if (roleErr) throw roleErr;

  console.log(`${email.padEnd(24)} ${PASSWORD}  role=${role}`);
}
