import { test, expect } from "./fixtures";
import type { ConsoleMessage, Response } from "@playwright/test";

/**
 * Public-surface smoke.
 *
 * Deliberately asserts on more than the status code. A soft failure — a page
 * that renders its shell while every data request 500s, or one that logs a CSP
 * violation — returns 200 and would pass a status-only check.
 */

const PUBLIC_ROUTES = [
  "/",
  "/solutions",
  "/industries",
  "/pricing",
  "/about",
  "/roadmap",
  "/careers",
  "/privacy",
  "/terms",
  "/book-demo",
];

for (const route of PUBLIC_ROUTES) {
  test(`${route} renders without console or network errors`, async ({ page }) => {
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("console", (msg: ConsoleMessage) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));
    page.on("response", (res: Response) => {
      // Same-origin only: third-party beacons failing is not our bug.
      if (res.status() >= 400 && new URL(res.url()).origin === new URL(page.url() || "http://localhost:3000").origin) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    const response = await page.goto(route, { waitUntil: "networkidle" });
    expect(response?.status(), `${route} status`).toBeLessThan(400);

    // A CSP violation is reported as a console error, so this is also the check
    // that the Supabase origin is reachable from the browser.
    expect(consoleErrors, `${route} console errors`).toEqual([]);
    expect(failedRequests, `${route} failed same-origin requests`).toEqual([]);
  });
}

test("no untranslated keys leak into the rendered page", async ({ page }) => {
  // A missing translation renders as its own dotted path, because
  // getNestedValue returns keys.join(".") on a miss. That is invisible to
  // every other check.
  await page.goto("/", { waitUntil: "networkidle" });
  const body = await page.locator("body").innerText();
  const leaked = body.match(/\b(nav|footer|hero|common|auth|solutions|bookDemo)\.[a-zA-Z]+(\.[a-zA-Z]+)*/g);
  expect(leaked ?? [], "dotted i18n keys visible on the page").toEqual([]);
});
