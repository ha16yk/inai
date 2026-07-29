// Latency probe for the running production build (npm run start + supabase start).
// Run from frontend/:  node scripts/perf-probe.mjs
// Measures infra floors (PostgREST, RPC, gotrue), anonymous TTFB, and
// signed-in page/API timings with a real browser session. Numbers land in
// docs/db/REMAINING.md history and commit messages — measure before claiming.
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
);
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
const APP = "http://localhost:3000";
const N = 15;

const svc = createClient(SB, SERVICE, { auth: { persistSession: false } });

async function timeIt(label, fn, n = N) {
  const times = [];
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    await fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const med = times[Math.floor(n / 2)].toFixed(1);
  const p95 = times[Math.floor(n * 0.95)].toFixed(1);
  const min = times[0].toFixed(1);
  console.log(`${label.padEnd(46)} med ${med}ms  p95 ${p95}ms  min ${min}ms`);
}

// ── Floors: DB / PostgREST / GoTrue directly ─────────────────────────────────
console.log("── infrastructure floors ──");
await timeIt("PostgREST: solutions?select=id&limit=1", async () => {
  await fetch(`${SB}/rest/v1/solutions?select=id&limit=1`, { headers: { apikey: ANON } });
});
await timeIt("RPC rate_limit_hit (service)", async () => {
  await svc.rpc("rate_limit_hit", { p_scope: "perfprobe", p_identifier: "x", p_limit: 1000000, p_window_seconds: 60 });
});

const { data: u } = await svc.auth.admin.createUser({
  email: `perf-${Date.now()}@example.com`,
  password: "E2e-test-password-1!",
  email_confirm: true,
});
const uid = u.user.id;
await svc.from("profiles").update({ role: "admin" }).eq("id", uid);

await timeIt("GoTrue: password grant (login)", async () => {
  await fetch(`${SB}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email: u.user.email, password: "E2e-test-password-1!" }),
  });
}, 10);
const tokenRes = await fetch(`${SB}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: { apikey: ANON, "Content-Type": "application/json" },
  body: JSON.stringify({ email: u.user.email, password: "E2e-test-password-1!" }),
});
const session = await tokenRes.json();
await timeIt("GoTrue: GET /user (the getUser() hop)", async () => {
  await fetch(`${SB}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${session.access_token}` } });
});

// ── Anonymous app requests ───────────────────────────────────────────────────
console.log("── anonymous app (prod build) ──");
for (const path of ["/", "/solutions", "/pricing", "/robots.txt", "/api/csrf"]) {
  await timeIt(`GET ${path}`, async () => {
    await fetch(`${APP}${path}`, { redirect: "manual" });
  });
}

// ── Signed-in requests with real browser cookies ─────────────────────────────
console.log("── signed-in (admin) app requests ──");
const browser = await chromium.launch();
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(`${APP}/auth/signin`);
await page.locator('input[type="email"]').fill(u.user.email);
await page.locator('input[type="password"]').fill("E2e-test-password-1!");
await page.locator('input[type="password"]').press("Enter");
await page.waitForURL(/\/(admin|dashboard)/, { timeout: 15000 });
const cookies = await ctx.cookies();
const jar = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
await browser.close();

for (const path of ["/admin", "/admin/leads", "/api/auth/me", "/api/admin/dashboard", "/api/admin/leads"]) {
  await timeIt(`GET ${path} (cookies)`, async () => {
    await fetch(`${APP}${path}`, { headers: { Cookie: jar }, redirect: "manual" });
  });
}

await svc.auth.admin.deleteUser(uid);
console.log("done");
process.exit(0);
