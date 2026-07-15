// Clear Vite's dependency optimizer cache before dev/build.
// On Windows, a stale or locked cache under node_modules/.vite often causes:
//   EPERM: operation not permitted, rename 'deps_temp_*' -> 'deps'
import { rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

for (const dir of [resolve(root, '.vite'), resolve(root, 'node_modules/.vite')]) {
  if (!existsSync(dir)) continue;
  try {
    rmSync(dir, { recursive: true, force: true });
    console.log(`[clean-vite-cache] removed ${dir}`);
  } catch (err) {
    console.warn(`[clean-vite-cache] could not remove ${dir}:`, err);
  }
}
