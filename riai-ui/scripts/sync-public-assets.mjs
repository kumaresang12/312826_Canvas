// Sync public assets that riai-ui serves at /images/*, /fonts/*, /config.js, etc.,
// from their single sources of truth, on every `pnpm dev` / `pnpm build`
// (predev/prebuild). riai-ui consumes both the Canvas framework and the old `web`
// app from SOURCE, so it mirrors their public assets the same way.
//
// Sources (merged into riai-ui/public, later wins on a name clash):
//   1. canvas-framework/packages/shell/public  → images/, fonts/   (shell chrome assets)
//   2. web/public                              → whole tree         (live legacy app assets, source of truth)
//
// NON-DESTRUCTIVE: assets are merged into riai-ui/public; same-named files are
// overwritten, everything else is preserved (e.g. riai-ui's own /images/reinventLogo.svg
// favicon, which neither source defines). Never wipe these dirs.
//
// During coexistence this is a copy (web still runs and needs its own public/). When web
// is deleted at cutover, web/public's assets simply become riai-ui's own.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, '../public');
mkdirSync(target, { recursive: true });

/** [sourceDir, subpaths] — subpaths === null copies the whole directory's contents. */
const sources = [
  [resolve(here, '../../canvas-framework/packages/shell/public'), ['images', 'fonts']],
  [resolve(here, '../../web/public'), null],
];

for (const [dir, subs] of sources) {
  if (!existsSync(dir)) {
    console.warn(`[sync-public-assets] source not found, skipping: ${dir}`);
    continue;
  }
  const items = subs ?? readdirSync(dir);
  for (const item of items) {
    const src = resolve(dir, item);
    if (!existsSync(src)) continue;
    // recursive + force merges into the existing dir, overwriting only same-named files.
    cpSync(src, resolve(target, item), { recursive: true, force: true });
  }
  console.log(`[sync-public-assets] synced from ${dir}`);
}
