import { test as base } from "@playwright/test";

/**
 * Public pages are gated behind an intro animation: ClientShell only renders
 * children once the Preloader reports done, and it remembers that in
 * sessionStorage. Without this the tests measure the preloader — which looks
 * like a page that renders nothing.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => {
      try { sessionStorage.setItem("inai_preloader_done", "1"); } catch { /* ignore */ }
    });
    await use(page);
  },
});

export { expect } from "@playwright/test";
