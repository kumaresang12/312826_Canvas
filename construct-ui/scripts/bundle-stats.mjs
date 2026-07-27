/**
 * bundle-stats.mjs — writes public/bundle-stats.json (+ dist/) that the Canvas
 * DevPanel's Bundle tab reads. Runs automatically after `pnpm build` via the
 * "postbuild" script. Pure Node, no dependencies.
 *
 * Skipped in CI (SKIP_BUNDLE_STATS=1 or CI=true) — the file is dev-only and
 * must not ship to production or create noisy git diffs in pipelines.
 */
if (process.env.SKIP_BUNDLE_STATS === '1' || process.env.CI === 'true') {
  console.log('[bundle-stats] skipped (CI build)');
  process.exit(0);
}

import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { gzipSync } from 'zlib';
import { fileURLToPath } from 'url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const distDir = join(root, 'dist');
const assetsDir = join(distDir, 'assets');

if (!existsSync(assetsDir)) {
  console.error('[bundle-stats] dist/assets not found — run the build first');
  process.exit(0); // never fail the build
}

// Map output filename -> "plugin-<id>" using the Vite manifest, so each plugin's
// lazy chunk is labelled by which plugin it belongs to (matches the DevPanel).
const fileToPlugin = new Map();
const manifestPath = join(distDir, '.vite', 'manifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const [src, entry] of Object.entries(manifest)) {
    const marker = 'packages/';
    const at = src.indexOf(marker);
    if (at === -1 || !entry.file) continue;
    const dir = src.slice(at + marker.length).split('/')[0];
    if (dir.endsWith('-plugin')) {
      fileToPlugin.set(entry.file.replace('assets/', ''), 'plugin-' + dir.slice(0, -'-plugin'.length));
    }
  }
}

function baseName(file) {
  const noExt = file.endsWith('.css') ? file.slice(0, -4) : file.slice(0, -3);
  // strip a trailing Vite content hash: -<8 chars from the base64url alphabet>
  // (the hash itself may contain '-' or '_', e.g. "Ddm-kKJ5")
  return noExt.replace(/-[A-Za-z0-9_-]{8}$/, '');
}

function classify(file) {
  if (fileToPlugin.has(file)) return fileToPlugin.get(file);
  if (file.endsWith('.css')) return 'styles';
  const base = baseName(file);
  if (base.endsWith('Adapter')) return 'auth-adapters';
  if (base === 'index') return 'app';
  return base; // a code-split chunk keeps its own readable name
}

const chunks = new Map();
for (const file of readdirSync(assetsDir)) {
  if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
  const full = join(assetsDir, file);
  const raw = statSync(full).size;
  const gz = gzipSync(readFileSync(full)).length;
  const name = classify(file);
  if (!chunks.has(name)) chunks.set(name, { name, files: [], sizeBytes: 0, gzipBytes: 0 });
  const c = chunks.get(name);
  c.files.push(file);
  c.sizeBytes += raw;
  c.gzipBytes += gz;
}

// Break each chunk down by source (canvas vs react vs your code) using the
// per-module byte buckets emitted by the bundleBuckets() build plugin. Final
// gz/raw is split proportionally to each bucket's rendered bytes.
const bucketsPath = join(distDir, '.vite', 'module-buckets.json');
const fileBuckets = existsSync(bucketsPath) ? JSON.parse(readFileSync(bucketsPath, 'utf8')) : {};
for (const c of chunks.values()) {
  const agg = {};
  for (const f of c.files) {
    const b = fileBuckets['assets/' + f] || fileBuckets[f] || {};
    for (const [k, v] of Object.entries(b)) agg[k] = (agg[k] || 0) + v;
  }
  const total = Object.values(agg).reduce((a, b) => a + b, 0);
  const keys = Object.keys(agg);
  if (total > 0 && keys.length > 1) {
    c.subChunks = keys
      .map((k) => ({
        name: k,
        sizeBytes: Math.round((c.sizeBytes * agg[k]) / total),
        gzipBytes: Math.round((c.gzipBytes * agg[k]) / total),
      }))
      .sort((a, b) => b.gzipBytes - a.gzipBytes);
  }
}

const stats = {
  generatedAt: new Date().toISOString(),
  chunks: [...chunks.values()].sort((a, b) => b.gzipBytes - a.gzipBytes),
};

const out = JSON.stringify(stats, null, 2);
mkdirSync(join(root, 'public'), { recursive: true });
writeFileSync(join(root, 'public', 'bundle-stats.json'), out);
if (existsSync(join(root, 'dist'))) writeFileSync(join(root, 'dist', 'bundle-stats.json'), out);
console.log('[bundle-stats] wrote bundle-stats.json (' + stats.chunks.length + ' chunks)');
