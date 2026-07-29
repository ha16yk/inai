import { test as base } from "@playwright/test";

/**
 * Public pages play a ~3s intro animation on the first visit of a session,
 * remembered in sessionStorage. Content renders underneath it either way
 * (ssr-public-html.spec.ts proves that), but tests that click things should
 * not wait out the intro — so pretend it already played.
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
