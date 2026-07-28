import { test, expect } from "./fixtures";
import { Client } from "pg";

/**
 * The two properties that were broken and are easy to break again:
 *   1. the catalogue on screen is the catalogue in the database
 *   2. protected surfaces are not reachable while signed out
 *
 * Counts are read from the database inside the test rather than hardcoded — a
 * hardcoded expectation passes whenever the page happens to render that many
 * cards, including for the wrong reason.
 */

const DB_URL =
  process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

async function query<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  const client = new Client({ connectionString: DB_URL });
  await client.connect();
  try {
    const res = await client.query(sql);
    return res.rows as T[];
  } finally {
    await client.end();
  }
}

test.describe("solutions catalogue is database-backed", () => {
  test("every published solution has a working detail page", async ({ page }) => {
    const rows = await query<{ slug: string; title_en: string }>(
      "select slug, title_en from solutions where is_published order by random() limit 5",
    );
    expect(rows.length, "seeded solutions").toBeGreaterThan(0);

    for (const row of rows) {
      const res = await page.goto(`/solutions/${row.slug}`);
      expect(res?.status(), `/solutions/${row.slug}`).toBe(200);
      await expect(page.locator("body")).toContainText(row.title_en);
    }
  });

  test("the listing renders as many solutions as the database publishes", async ({ page }) => {
    const [{ count }] = await query<{ count: string }>(
      "select count(*)::text as count from solutions where is_published",
    );
    await page.goto("/solutions", { waitUntil: "networkidle" });

    const body = await page.locator("body").innerText();
    const titles = await query<{ title_en: string }>(
      "select title_en from solutions where is_published",
    );
    const rendered = titles.filter((t) => body.includes(t.title_en)).length;

    expect(rendered, `rendered ${rendered} of ${count} published solutions`).toBe(Number(count));
  });

  test("the sitemap advertises only pages that exist", async ({ request, page }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const solutionUrls = urls.filter((u) => u.includes("/solutions/"));
    expect(solutionUrls.length, "solution URLs in sitemap").toBeGreaterThan(0);

    // Spot-check a few rather than all of them: this asserts the sitemap and
    // the router agree, which is what regressed before.
    for (const url of solutionUrls.slice(0, 3)) {
      const slug = url.split("/solutions/")[1];
      const res = await page.goto(`/solutions/${slug}`);
      expect(res?.status(), url).toBe(200);
    }
  });
});

test.describe("protected surfaces are closed while signed out", () => {
  for (const path of ["/admin", "/admin/leads", "/developer", "/dashboard"]) {
    test(`${path} redirects an anonymous visitor`, async ({ page }) => {
      await page.goto(path);
      expect(page.url(), `${path} should not stay on the protected URL`).not.toContain(path);
      // The shell itself must not render either.
      await expect(page.locator("body")).not.toContainText("Sign out");
    });
  }

  for (const api of ["/api/admin/leads", "/api/admin/clients", "/api/developer/tasks"]) {
    test(`${api} rejects an anonymous request`, async ({ request }) => {
      const res = await request.get(api);
      expect([401, 403], `${api} status ${res.status()}`).toContain(res.status());
    });
  }
});
