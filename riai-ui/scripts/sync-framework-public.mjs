// Sync the Canvas framework's shared public assets (logo, avatar, hero
// backgrounds, theme icons, web fonts) into riai-ui's publicDir so they resolve
// at /images/* and /fonts/* (see @canvas/ui assets/index.ts → `${BASE_URL}...`).
//
// riai-ui consumes the framework from SOURCE (vite aliases), so we mirror its
// assets the same way: refreshed from the single source of truth on every
// `pnpm dev` / `pnpm build` (predev/prebuild).
//
// NON-DESTRUCTIVE: framework files are MERGED into public/images & public/fonts
// (same-named files overwritten), and riai-ui's own assets in those dirs
// (e.g. /images/reinventLogo.svg used as the favicon) are left untouched.
// Never wipe these dirs — they hold product-owned files too.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const frameworkPublic = resolve(here, '../../canvas-framework/packages/shell/public');
const targetPublic = resolve(here, '../public');

if (!existsSync(frameworkPublic)) {
  console.error(`[sync-framework-public] framework public dir not found: ${frameworkPublic}`);
  process.exit(1);
}

for (const dir of ['images', 'fonts']) {
  const src = resolve(frameworkPublic, dir);
  if (!existsSync(src)) continue;
  const dest = resolve(targetPublic, dir);
  mkdirSync(dest, { recursive: true });
  // recursive + force merges into the existing dir, overwriting only same-named
  // files; product-owned files in dest are preserved.
  cpSync(src, dest, { recursive: true, force: true });
  console.log(`[sync-framework-public] ${dir}/ synced (merge)`);
}
