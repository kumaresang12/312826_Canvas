// Sync public assets that construct-ui serves at /images/*, /fonts/*, /config.js, etc.,
// from their single sources of truth, on every `pnpm dev` / `pnpm build`
// (predev/prebuild). construct-ui consumes both the RIAI framework and the old `web`
// app from SOURCE, so it mirrors their public assets the same way.
//
// Sources (merged into construct-ui/public, later wins on a name clash):
//   1. node_modules/@riai/canvas-shell/public → images/, fonts/  (shell chrome assets, from the
//      installed package — skipped gracefully until the package ships public/ in `files`, >= 0.0.2)
//   2. web/public                             → whole tree        (live legacy app assets, source of truth)
//
// NON-DESTRUCTIVE: assets are merged into construct-ui/public; same-named files are
// overwritten, everything else is preserved (e.g. construct-ui's own /images/reinventLogo.svg
// favicon, which neither source defines). Never wipe these dirs.
//
// During coexistence this is a copy (web still runs and needs its own public/). When web
// is deleted at cutover, web/public's assets simply become construct-ui's own.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(here, '../public');
mkdirSync(target, { recursive: true });

/** [sourceDir, subpaths] — subpaths === null copies the whole directory's contents. */
const sources = [
  [resolve(here, '../node_modules/@riai/canvas-shell/public'), ['images', 'fonts']],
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
