/**
 * step-definitions/shared/auth.steps.mjs
 *
 * Auth flow using an Accenture SSO session saved in auth.json.
 * Run "npm run save-auth" once to create auth.json.
 */

import { Given } from "@cucumber/cucumber";
import { expect } from "playwright/test";
import "dotenv/config";

const DEFAULT_PROJECT = process.env.UMP_PROJECT_ID ?? "spring-2025";

Given(
  "the user is authenticated as a Senior Marketing Strategist",
  { timeout: 60_000 },
  async function () {
    await this.page.goto(this.baseUrl);

    // Wait for the page to settle: either we are already on /home (active session)
    // or the "Login with SSO" button appears (session expired)
    const basePath = new URL(this.baseUrl).pathname;
    await Promise.race([
      this.page.waitForURL(`**${basePath}/home**`, { timeout: 15_000 }),
      this.page.locator("button.login-sso-btn").waitFor({ state: "visible", timeout: 15_000 }),
    ]).catch(() => {}); // ignore if neither resolves within 15s

    // If "Login with SSO" appeared, click it
    const ssoBtn = this.page.locator("button.login-sso-btn");
    if (await ssoBtn.isVisible().catch(() => false)) {
      await ssoBtn.click({ noWaitAfter: true });
      // Wait for SSO redirect — if the Microsoft session is active no MFA is required
      await this.page.waitForURL(`**${basePath}**`, { timeout: 30_000 });
      await this.page.waitForLoadState("networkidle", { timeout: 20_000 });
    }

    // Final check — if we are still on a login page, the session has expired
    const url = this.page.url();
    let hostname = "";
    let pathname = "";
    try {
      const parsedUrl = new URL(url);
      hostname = parsedUrl.hostname.toLowerCase();
      pathname = parsedUrl.pathname;
    } catch {
      // Keep graceful behavior if URL parsing fails
    }

    const isMicrosoftLoginHost =
      hostname === "login.microsoftonline.com" ||
      hostname === "microsoftonline.com" ||
      hostname.endsWith(".microsoftonline.com");

    const isStuckOnLogin =
      isMicrosoftLoginHost ||
      pathname.includes("/keycloak") ||
      url.includes("/keycloak");

    if (isStuckOnLogin) {
      throw new Error(
        "SSO session expired — manual authentication with MFA required.\n" +
        "Run:  npm run save-auth\n" +
        `Current URL: ${url}`
      );
    }
  }
);

Given(
  "the Being client configuration BR-01 is active",
  { timeout: 10_000 },
  async function () {
    await expect(this.page.locator("body")).toBeVisible({ timeout: 5_000 });
  }
);

Given(
  "the user types this prompt to create a Brief: {string}",
  { timeout: 15_000 },
  async function (prompt) {
    const input = this.page.locator("div.rounded-2xl input").first();
    await input.waitFor({ state: "visible", timeout: 10_000 });
    await input.fill(prompt);
    this.briefPrompt = prompt;
    console.log(`   Brief prompt typed: "${prompt.slice(0, 60)}..."`);
  }
);

Given(
  "the user clicks the Briefs button in the left sidebar",
  { timeout: 15_000 },
  async function () {
    const briefsNavItem = this.page.locator(
      'button.sidebar-nav-item:has(span:text("Briefs")), ' +
      'button[role="menuitem"]:has(span:text("Briefs"))'
    ).first();
    await briefsNavItem.waitFor({ state: "visible", timeout: 10_000 });
    await briefsNavItem.click();
    await this.page.waitForLoadState("networkidle", { timeout: 15_000 });
  }
);

Given(
  "the Brief Creation page is displayed",
  { timeout: 15_000 },
  async function () {
    // The Brief Creation page (UmpBriefNewPage) shows an input pill div.rounded-2xl
    await this.page
      .locator("div.rounded-2xl input")
      .first()
      .waitFor({ state: "visible", timeout: 10_000 });
  }
);

Given(
  "the user is on the {string} page",
  { timeout: 60_000 },
  async function (pageName) {
    if (pageName === "Brief Configuration") {
      // ── Real flow to reach the Brief Configuration page ──────────────────
      // If a previous step already navigated to Briefs and filled the prompt
      // (via "the user clicks the Briefs button" + "the user types this prompt"),
      // skip navigation and input — just click Send.

      const promptInput = this.page.locator("div.rounded-2xl input").first();
      const alreadyOnCreationPage = await promptInput.isVisible({ timeout: 3_000 }).catch(() => false);

      if (!alreadyOnCreationPage) {
        // Step 1 — Click the "Briefs" nav item in the sidebar
        const briefsNavItem = this.page.locator(
          'button.sidebar-nav-item:has(span:text("Briefs")), ' +
          'button[role="menuitem"]:has(span:text("Briefs"))'
        ).first();
        await briefsNavItem.waitFor({ state: "visible", timeout: 10_000 });
        await briefsNavItem.click();
        await this.page.waitForLoadState("networkidle", { timeout: 15_000 });
        await promptInput.waitFor({ state: "visible", timeout: 10_000 });
      }

      // Step 2 — Fill prompt only if not already filled by a previous step
      const currentValue = await promptInput.inputValue().catch(() => "");
      if (!currentValue.trim()) {
        await promptInput.fill(
          this.briefPrompt ??
          process.env.UMP_TEST_PROMPT ??
          "Create a brief for Nike UK sports campaign Q3 2025 targeting 18-35 year olds via digital channels"
        );
      }

      // Step 3 — Click Send (UmpBriefNewPage.tsx line 247: aria-label="Send")
      await this.page.click('button[aria-label="Send"]');

      // Step 4 — Wait for the Brief Configuration canvas to load
      // The route passes through /brief/pending then arrives at /brief/:briefId
      await this.page.waitForURL("**/brief/**", { timeout: 30_000 });
      await this.page.waitForLoadState("networkidle", { timeout: 20_000 });

      // Step 5 — The bot asks "Pre-fill or do it yourself?"
      // Click "Do it myself" to access the canvas with empty cards
      // (UmpBriefEditPage.tsx line 668: { label: 'Do it myself', onClick: ... })
      const doItMyselfBtn = this.page.locator('button:has-text("Do it myself")');
      await doItMyselfBtn.waitFor({ state: "visible", timeout: 15_000 });
      await this.page.waitForTimeout(500);
      await doItMyselfBtn.click();

      // Step 6 — Wait for at least one SectionCard to be visible in the canvas
      // (max 20 seconds — the system takes a few seconds to render the cards)
      await this.page
        .locator("section.bg-figma-surface-muted")
        .first()
        .waitFor({ state: "visible", timeout: 20_000 });

      return;
    }

    // ── "UMP home" — click Briefs in the sidebar → UmpBriefNewPage with empty input ──
    if (pageName === "UMP home") {
      const briefsNavItem = this.page.locator(
        'button.sidebar-nav-item:has(span:text("Briefs")), ' +
        'button[role="menuitem"]:has(span:text("Briefs"))'
      ).first();
      await briefsNavItem.waitFor({ state: "visible", timeout: 10_000 });
      await briefsNavItem.click();
      await this.page.waitForLoadState("networkidle", { timeout: 15_000 });

      // Wait for the input field to be visible (UmpBriefNewPage)
      await this.page
        .locator("div.rounded-2xl input")
        .first()
        .waitFor({ state: "visible", timeout: 10_000 });

      return;
    }

    // ── Direct navigation for other pages ────────────────────────────────────
    const routes = {
      "Home":   "/home",
      "Briefs": "/home/briefs",
    };
    const path = routes[pageName];
    if (!path) {
      throw new Error(
        `Page "${pageName}" is not mapped in auth steps.\n` +
        `Available routes: Brief Configuration, UMP home, ${Object.keys(routes).join(", ")}`
      );
    }
    await this.page.goto(`${this.baseUrl}${path}`);
    await this.page.waitForLoadState("networkidle", { timeout: 20_000 });
  }
);
