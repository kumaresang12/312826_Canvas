/**
 * support/world.mjs
 *
 * Gestisce il ciclo di vita del browser per i test Cucumber + Playwright.
 *
 * ── MODALITÀ LOCALE ──────────────────────────────────────────────────────────
 *   Apre Edge usando il profilo REALE di Windows (carlo.gallo@accenture.com).
 *   La sessione SSO Accenture è già attiva nel profilo → nessun login manuale.
 *
 *   VIDEO RECORDING:
 *     Imposta VIDEO=true in .env per registrare il video di ogni test run.
 *     I video vengono salvati in reports/videos/<scenario-name>.webm
 *
 *   ⚠  IMPORTANTE: chiudi Edge prima di eseguire "npm test"
 *
 * ── MODALITÀ CI (CI=true) ────────────────────────────────────────────────────
 *   Apre Chromium headless (nessuna UI) con una sessione pre-autenticata
 *   caricata dal file auth.json (generato in locale con "npm run save-auth"
 *   e distribuito in CI tramite il secret AUTH_STATE di GitHub Actions).
 *
 *   Variabili d'ambiente richieste in CI:
 *     CI=true
 *     UMP_BASE_URL=https://<ambiente-di-test>
 *     AUTH_STATE_FILE=auth.json   (opzionale, default: auth.json)
 */

import { setWorldConstructor, World } from "@cucumber/cucumber";
import { chromium }                   from "playwright";
import { mkdirSync, existsSync }      from "fs";
import * as os                        from "os";
import * as path                      from "path";
import { fileURLToPath }              from "url";
import { dirname, resolve }           from "path";
import "dotenv/config";

const __dir      = dirname(fileURLToPath(import.meta.url));
const VIDEOS_DIR = resolve(__dir, "../reports/videos");
const EDGE_PROFILE = path.join(
  os.homedir(),
  "AppData", "Local", "Microsoft", "Edge", "User Data"
);

export class UMPWorld extends World {
  constructor(options) {
    super(options);
    this.context      = null;
    this.page         = null;
    this._browser     = null;                                    // usato solo in CI
    this.baseUrl      = process.env.UMP_BASE_URL ?? "http://localhost:3000";
    this.videoEnabled = process.env.VIDEO === "true";
  }

  async openBrowser() {
    // ── CI: Chromium headless + sessione pre-autenticata (storageState) ──────
    if (process.env.CI) {
      const authFile = process.env.AUTH_STATE_FILE ?? "auth.json";

      if (!existsSync(authFile)) {
        throw new Error(
          `[CI] File di autenticazione non trovato: ${authFile}\n` +
          "Assicurarsi che il secret AUTH_STATE sia configurato in GitHub Actions."
        );
      }

      this._browser = await chromium.launch({ headless: true });
      this.context  = await this._browser.newContext({
        storageState: authFile,
        viewport: { width: 1920, height: 1080 },
      });

    // ── LOCALE: Edge persistente con profilo reale ────────────────────────────
    } else {
      if (this.videoEnabled) {
        mkdirSync(VIDEOS_DIR, { recursive: true });
      }

      this.context = await chromium.launchPersistentContext(EDGE_PROFILE, {
        channel:  "msedge",
        headless: false,
        slowMo:   Number(process.env.SLOW_MO ?? 0),
        viewport: null,
        args: [
          "--profile-directory=Default",
          "--no-first-run",
          "--no-default-browser-check",
          "--disable-sync",
          "--disable-features=msEdgeSyncOAuth,msEdgeEnableNTPFirstRunExperience,IdentityConsistencyBetweenBrowserAndCookieJar",
          "--start-maximized",
        ],
        ...(this.videoEnabled && {
          recordVideo: {
            dir:  VIDEOS_DIR,
            size: { width: 1920, height: 1080 },
          },
        }),
      });
    }

    this.page = this.context.pages()[0] ?? await this.context.newPage();
    this.page.setDefaultTimeout(15_000);
  }

  async closeBrowser() {
    if (!this.context) return;
    // Race against a 20 s timeout: Edge è lento a salvare il profilo in locale;
    // in CI il contesto si chiude subito ma il timeout protegge da eventuali hang.
    await Promise.race([
      this.context.close(),
      new Promise(resolve => setTimeout(resolve, 20_000)),
    ]).catch(() => {});
    this.context = null;

    // In CI chiude anche il browser padre (non necessario con launchPersistentContext)
    await this._browser?.close().catch(() => {});
    this._browser = null;
  }
}

setWorldConstructor(UMPWorld);
