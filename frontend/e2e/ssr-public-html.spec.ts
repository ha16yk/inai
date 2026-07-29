import { test as jsTest, expect } from "@playwright/test";
import { test as returningVisitorTest } from "./fixtures";

/**
 * The served HTML must be the page, not an empty shell.
 *
 * ClientShell used to mount children only after the Preloader reported done,
 * so the HTML for every public route shipped with literally zero <a> tags —
 * an SEO risk for a marketing site, and the reason early HTML-level checks
 * measured the preloader instead of the page. The fix renders children
 * unconditionally and keeps the preloader as an overlay on top.
 *
 * The raw-response specs below use the request fixture on purpose: no browser,
 * no JavaScript, just the bytes a crawler receives.
 */

jsTest("/ raw HTML contains real navigation links", async ({ request }) => {
  const res = await request.get("/");
  expect(res.status()).toBe(200);
  const html = await res.text();

  expect(html, "served HTML links to the catalogue").toContain('href="/solutions"');
  const anchors = html.match(/<a[\s>]/g) ?? [];
  expect(anchors.length, "anchor count in served HTML").toBeGreaterThanOrEqual(5);
});

jsTest("/solutions raw HTML contains the catalogue", async ({ request }) => {
  const res = await request.get("/solutions");
  expect(res.status()).toBe(200);
  const html = await res.text();

  const detailLinks = new Set(html.match(/href="\/solutions\/[a-z0-9-]+"/g) ?? []);
  expect(
    detailLinks.size,
    "distinct solution-detail links in served HTML",
  ).toBeGreaterThanOrEqual(20);
});

jsTest("first-time visitors get the overlay ON TOP of content, with a no-JS escape", async ({ request }) => {
  const res = await request.get("/");
  const html = await res.text();

  // Overlay and content coexist in the same document — overlay, not gate.
  expect(html, "intro overlay present for a first visit").toContain("data-preloader-overlay");
  expect(html, "content present beneath the overlay").toContain('href="/solutions"');

  // Browsers with JavaScript disabled must not be left staring at the panels,
  // and scroll-reveal elements (inline opacity:0) must be forced visible.
  // Assert the RULES, not just the tag: React once entity-escaped the quoted
  // selectors into invalid CSS, which a "<noscript> exists" check waves past.
  const noscript = html.match(/<noscript><style>(.*?)<\/style><\/noscript>/s)?.[1] ?? "";
  expect(noscript, "noscript hides the overlay").toContain("[data-preloader-overlay]{display:none");
  expect(noscript, "noscript restores hidden scroll-reveal elements").toContain('[style="opacity:0"]');
  expect(noscript, "noscript CSS must not be entity-escaped").not.toContain("&quot;");
});

jsTest("first visit: preloader plays, then reveals an interactive page", async ({ page }) => {
  // Plain page fixture — sessionStorage flag NOT pre-set, so the intro runs.
  await page.goto("/");
  const overlay = page.locator("[data-preloader-overlay]");
  await expect(overlay, "intro overlay shows on a first visit").toBeVisible();

  // While the curtain is up, the invisible page beneath must be unreachable:
  // inert kills focus/clicks/AT, and the document must not scroll.
  await expect(page.locator("div[inert]"), "content is inert during the intro").toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.overflow), {
      message: "document scroll is locked during the intro",
    })
    .toBe("hidden");

  // The GSAP timeline runs ~3s; allow slack for slow CI.
  await expect(overlay, "intro overlay removes itself").toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("div[inert]"), "inert lifts with the curtain").toHaveCount(0);
  const overflowAfter = await page.evaluate(() => document.documentElement.style.overflow);
  expect(overflowAfter, "scroll unlocks with the curtain").not.toBe("hidden");

  const flag = await page.evaluate(() => sessionStorage.getItem("inai_preloader_done"));
  expect(flag, "completion is remembered for the session").toBe("1");

  // The revealed page is genuinely interactive — a click lands, not just
  // visible. (An overlay left pointer-events-auto would swallow this.)
  await page.locator('a[href="/solutions"]').first().click();
  await expect(page).toHaveURL(/\/solutions$/);
});

returningVisitorTest("returning visit: no intro, content immediately visible", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  // The head script stamps <html data-preloader-done> before first paint and
  // globals.css hides the overlay off it, so not even a pre-hydration frame
  // shows the panels.
  await expect(page.locator("html")).toHaveAttribute("data-preloader-done", "");
  await expect(page.locator("[data-preloader-overlay]")).toBeHidden();
  await expect(page.locator('a[href="/solutions"]').first()).toBeVisible();
});
