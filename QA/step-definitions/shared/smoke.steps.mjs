/**
 * step-definitions/shared/smoke.steps.mjs
 *
 * Reusable steps for CI/CD smoke and integration tests.
 * These steps verify basic application health and navigation,
 * without depending on specific card content.
 */

import { Then } from "@cucumber/cucumber";
import { expect } from "playwright/test";

/**
 * Verifies that the user is on the application landing page after authentication.
 * Checks:
 *   1. URL does not contain login / SSO pages
 *   2. The main layout is rendered (sidebar navigation is visible)
 */
Then(
  "the user showing the landing page",
  { timeout: 20_000 },
  async function () {
    // 1. Confirm we are not stuck on a login/SSO page
    const url = this.page.url();
    expect(
      url,
      `Expected to be on the landing page, but URL is: ${url}`
    ).not.toMatch(/login\.microsoftonline|microsoftonline\.com|keycloak|\/login/i);

    // 2. Wait for the main application shell to be visible.
    //    The sidebar nav item for "Briefs" is a reliable landmark present on every page.
    const sidebar = this.page.locator(
      'button.sidebar-nav-item, button[role="menuitem"], nav, aside'
    ).first();
    await sidebar.waitFor({ state: "visible", timeout: 15_000 });

    console.log(`   ✓ Landing page displayed — URL: ${url}`);
  }
);
