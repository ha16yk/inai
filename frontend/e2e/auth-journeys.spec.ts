import { test, expect, type Page, type ConsoleMessage, type Response } from "@playwright/test";
import {
  createUser,
  cleanupUsers,
  deleteUserByEmail,
  signInViaUi,
  confirmationLinkFor,
  serviceClient,
  TEST_PASSWORD,
} from "./helpers";

/**
 * The signed-in half of the suite. Until now every spec ran anonymous; these
 * cover the surfaces that only exist behind a session — the signup journey,
 * the admin console, the developer portal, and the role boundary between them.
 *
 * No preloader fixture: /auth and the app shells skip the intro entirely.
 */

test.afterAll(cleanupUsers);

/** Collect console errors and failed same-origin responses, smoke-spec style. */
function watchForErrors(page: Page) {
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on("console", (msg: ConsoleMessage) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on("response", (res: Response) => {
    if (
      res.status() >= 400 &&
      new URL(res.url()).origin === new URL(page.url() || "http://localhost:3000").origin
    ) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });
  return { consoleErrors, failedRequests };
}

test("signup → email confirmation → dashboard, end to end", async ({ page }) => {
  const email = `e2e-journey-${Date.now()}@example.com`;

  try {
    await page.goto("/auth/signup");
    await page.locator('input[type="text"]').fill("E2E Journey");
    await page.locator('input[type="email"]').fill(email);
    const passwords = page.locator('input[type="password"]');
    await passwords.nth(0).fill(TEST_PASSWORD);
    await passwords.nth(1).fill(TEST_PASSWORD);
    await passwords.nth(1).press("Enter");

    // The "check your inbox" screen echoes the address — locale-independent.
    await expect(page.getByText(email), "sent screen appears").toBeVisible({ timeout: 15_000 });

    // The email is real: Mailpit received it and it carries a verify link.
    const link = await confirmationLinkFor(email);

    // Following the link drives GoTrue → /auth/callback code exchange → a
    // signed-in landing. This exercises the PKCE verifier cookie, the
    // callback's redirect sanitizer, and the dashboard layout guard at once.
    await page.goto(link);
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

    // Signed in for real — not bounced back to a signin form.
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
  } finally {
    await deleteUserByEmail(email);
  }
});

test("admin signs in and the console pages render without errors", async ({ page }) => {
  const admin = await createUser("admin", "admin");
  const { consoleErrors, failedRequests } = watchForErrors(page);

  // An admin signing in is routed to the admin console, not the client home.
  await signInViaUi(page, admin.email, admin.password, /\/(admin|dashboard)/);

  for (const route of ["/admin", "/admin/leads", "/admin/solutions"]) {
    await page.goto(route, { waitUntil: "networkidle" });
    expect(page.url(), `${route} does not bounce a signed-in admin`).toContain(route);
    await expect(page.locator("main"), `${route} renders its shell`).toBeVisible();
  }

  expect(consoleErrors, "admin console errors").toEqual([]);
  expect(failedRequests, "admin failed same-origin requests").toEqual([]);
});

test("developer signs in and the portal renders without errors", async ({ page }) => {
  const dev = await createUser("developer", "developer");
  const { consoleErrors, failedRequests } = watchForErrors(page);

  await signInViaUi(page, dev.email, dev.password, /\/(developer|dashboard)/);

  for (const route of ["/developer", "/developer/tasks"]) {
    await page.goto(route, { waitUntil: "networkidle" });
    expect(page.url(), `${route} does not bounce a signed-in developer`).toContain(route);
    await expect(page.locator("main"), `${route} renders its shell`).toBeVisible();
  }

  expect(consoleErrors, "developer portal console errors").toEqual([]);
  expect(failedRequests, "developer failed same-origin requests").toEqual([]);
});

test("a deleted account stops working immediately, not when its token expires", async ({ page }) => {
  const victim = await createUser("client", "deleted");
  await signInViaUi(page, victim.email, victim.password, /\/dashboard/);
  await expect(page.locator("main"), "dashboard renders while the account exists").toBeVisible();

  // Delete server-side, as an operator would — the browser keeps its cookie
  // and the access token stays cryptographically valid for the rest of the
  // hour. Local JWT verification cannot see the deletion, so the profiles row
  // (ON DELETE CASCADE) is what middleware checks.
  await serviceClient().auth.admin.deleteUser(victim.id);

  await page.goto("/dashboard");
  await page.waitForURL(/\/auth\/signin/, { timeout: 15_000 });

  // The session cookie is gone, not merely redirected past.
  const authCookies = (await page.context().cookies()).filter((c) =>
    /^sb-.*-auth-token/.test(c.name),
  );
  expect(authCookies.filter((c) => c.value !== ""), "auth cookies cleared").toEqual([]);
});

test("a signed-in client is kept out of the admin console and its APIs", async ({ page }) => {
  const client = await createUser("client", "client");
  await signInViaUi(page, client.email, client.password, /\/dashboard/);

  // Page-level: the admin layout guard redirects a client to their own home.
  await page.goto("/admin");
  await page.waitForURL(/\/dashboard/, { timeout: 15_000 });

  // API-level: the same session (page.request shares cookies) is rejected by
  // the route guard. The anonymous variant is covered elsewhere; this is the
  // authenticated-but-unauthorized case, which is the one privilege bugs hide in.
  const res = await page.request.get("/api/admin/leads");
  expect([401, 403], "client hitting an admin API").toContain(res.status());
});
