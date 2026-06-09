/**
 * support/hooks.mjs
 * Before/After/AfterStep hooks — browser lifecycle, screenshot on failure,
 * video rename, delay tra step.
 */

import { Before, After, AfterStep, Status } from "@cucumber/cucumber";
import { renameSync, existsSync }            from "fs";
import { resolve, dirname }                  from "path";
import { fileURLToPath }                     from "url";

const __dir      = dirname(fileURLToPath(import.meta.url));
const VIDEOS_DIR = resolve(__dir, "../reports/videos");

// Pausa di 1 secondo dopo ogni step per dare tempo all'UI di aggiornarsi
const STEP_DELAY_MS = 1_000;

Before({ timeout: 30_000 }, async function () {
  await this.openBrowser();
});

AfterStep(async function () {
  await new Promise(resolve => setTimeout(resolve, STEP_DELAY_MS));
});

After({ timeout: 60_000 }, async function (scenario) {
  // Screenshot allegato al report in caso di fallimento
  if (scenario.result?.status === Status.FAILED) {
    const screenshot = await this.page?.screenshot({ fullPage: true });
    if (screenshot) {
      this.attach(screenshot, "image/png");
    }
  }

  // Salva il path del video PRIMA di chiudere il browser
  let videoPath = null;
  if (this.videoEnabled && this.page) {
    videoPath = await this.page.video()?.path().catch(() => null);
  }

  // Chiude il browser (necessario per finalizzare il file video)
  await this.closeBrowser();

  // Rinomina il video con il nome dello scenario (es: RIAI-5323_user-submits-intent.webm)
  if (videoPath && existsSync(videoPath)) {
    const safeName = scenario.pickle.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 80);
    const ticketTag = scenario.pickle.tags
      .map(t => t.name.replace("@", ""))
      .find(t => t.startsWith("RIAI-")) ?? "test";
    const newPath = resolve(VIDEOS_DIR, `${ticketTag}_${safeName}.webm`);
    renameSync(videoPath, newPath);
    console.log(`  🎥 Video salvato: reports/videos/${ticketTag}_${safeName}.webm`);
  }
});
