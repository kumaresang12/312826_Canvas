/**
 * generate-bundle-stats.mjs
 *
 * Runs automatically after `pnpm build` (via the "postbuild" npm script).
 * Reads dist/assets/, groups files by chunk name, and writes
 * public/bundle-stats.json — which Vite serves at /bundle-stats.json
 * in both dev (after a build has been run) and production.
 *
 * The DevPanel reads this file to display real KB numbers for each chunk.
 */

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'fs';
import { resolve, join } from 'path';
import { fileURLToPath } from 'url';
import { createGzip } from 'zlib';
import { createReadStream } from 'fs';
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';
import { tmpdir } from 'os';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distDir    = resolve(__dirname, '../dist');
const assetsDir  = join(distDir, 'assets');
const outputPath = resolve(__dirname, '../public/bundle-stats.json');

// Ensure public/ exists (it's not committed since the shell has no static assets yet)
mkdirSync(resolve(__dirname, '../public'), { recursive: true });

if (!existsSync(assetsDir)) {
  console.error('[bundle-stats] dist/assets/ not found — run `pnpm build` first');
  process.exit(1);
}

// ── measure gzip size of a file ──────────────────────────────────────────────
async function gzipSize(filePath) {
  const tmp = join(tmpdir(), `riai-stats-${Date.now()}.gz`);
  await pipeline(createReadStream(filePath), createGzip(), createWriteStream(tmp));
  const size = statSync(tmp).size;
  try { statSync(tmp); } catch (_) { /* cleanup */ }
  return size;
}

// ── build chunk name map from Vite manifest ──────────────────────────────────
// With @module-federation/vite, chunk filenames no longer use the plugin-/vendor-
// naming convention — MF manages its own output names. We use the Vite manifest
// (dist/.vite/manifest.json) to map each source module → chunk file, then derive
// a human-readable chunk name from the source path.
//
// Top-level buckets:
//   vendor-react  — React + ReactDOM shared wrappers (cached aggressively)
//   plugin-*      — one per guest plugin (only downloaded on access)
//   shell         — everything else: app code + MF infra + auth adapters
//
// The shell bucket has sub-chunks for drill-down in the DevPanel:
//   shell-app     — actual routing/auth/providers code
//   mf-runtime    — Phase 2 MF host infrastructure (22 kB, always present)
//   auth-adapters — BffCookieAdapter + OfflineDevelopmentAdapter (lazy, tiny)
const manifestPath = join(distDir, '.vite', 'manifest.json');
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8'))
  : {};

/** Classify a filename into a TOP-LEVEL chunk name (vendor-react / plugin-* / shell) */
function classifyFile(file) {
  // React/ReactDOM shared wrappers emitted by @module-federation/vite → vendor-react
  if (file.includes('react_mf_2_dom') || file.includes('react-dom')) return 'vendor-react';
  if (file.includes('react_mf_1_jsx') || file.includes('jsx-runtime'))  return 'vendor-react';
  if (file.match(/__virtual_mf_.*react/) || file.match(/_virtual_mf_.*react/)) return 'vendor-react';
  // Everything else is the shell (MF infra, auth adapters, app code all roll up here)
  return 'shell';
}

/** Classify a shell-bucket file into a sub-chunk name for drill-down */
function classifyShellSubChunk(file) {
  if (file.startsWith('BffCookieAdapter') || file.startsWith('OfflineDevelopmentAdapter')) return 'auth-adapters';
  if (
    file.startsWith('virtual_mf-REMOTE_ENTRY_ID') ||
    file.startsWith('_virtual_mf-localSharedImportMap') ||
    file.startsWith('_virtual_mf') ||
    file.startsWith('__virtual_mf') ||
    file.startsWith('hostInit') ||
    file.startsWith('preload-helper') ||
    file.startsWith('virtualExposes') ||
    file.startsWith('remoteEntry')
  ) return 'mf-runtime';
  return 'shell-app';
}

/** Map from output filename → human-readable chunk name */
const fileToChunkName = new Map();

for (const [src, entry] of Object.entries(manifest)) {
  const file = entry.file; // e.g. "assets/index-Ck78ycp9.js"
  if (!file) continue;
  const basename = file.replace('assets/', '');

  let chunkName;
  if (src.includes('hello-world-plugin')) {
    chunkName = 'plugin-hello-world';
  } else if (src.includes('kitchen-sink-plugin')) {
    chunkName = 'plugin-kitchen-sink';
  } else if (src.includes('-plugin')) {
    // Any future plugin: extract the plugin id from the path
    const match = src.match(/plugins\/([^/]+)\/src/);
    chunkName = match ? `plugin-${match[1]}` : 'plugin-unknown';
  } else if (src === 'index.html') {
    chunkName = 'shell';
  } else {
    continue; // fall through to filename-based classifier below
  }
  fileToChunkName.set(basename, chunkName);
}

// ── group asset files by chunk name ─────────────────────────────────────────
const jsFiles = readdirSync(assetsDir).filter(f => f.endsWith('.js'));
const chunkMap = new Map();

for (const file of jsFiles) {
  const filePath = join(assetsDir, file);
  const rawSize  = statSync(filePath).size;

  // Manifest-derived name wins (plugin chunks); fall back to filename classifier
  const chunkName = fileToChunkName.get(file) ?? classifyFile(file);

  if (!chunkMap.has(chunkName)) {
    chunkMap.set(chunkName, { name: chunkName, files: [], sizeBytes: 0, gzipBytes: 0 });
  }
  const chunk = chunkMap.get(chunkName);
  chunk.files.push(file);
  chunk.sizeBytes += rawSize;
}

// ── gzip each chunk ──────────────────────────────────────────────────────────
console.log('[bundle-stats] Measuring gzip sizes…');
for (const chunk of chunkMap.values()) {
  let total = 0;
  for (const file of chunk.files) {
    total += await gzipSize(join(assetsDir, file));
  }
  chunk.gzipBytes = total;
}

// ── build shell sub-chunk breakdown ──────────────────────────────────────────
// The 'shell' bucket contains several distinct concerns. Build a subChunks array
// so the DevPanel can show the combined total by default but allow drill-down.
// Sub-chunks use the internal category names (mf-runtime, shell-app, auth-adapters).
const shellSubChunkMap = new Map();

for (const file of jsFiles) {
  const filePath = join(assetsDir, file);
  const rawSize  = statSync(filePath).size;
  const topLevel = fileToChunkName.get(file) ?? classifyFile(file);
  if (topLevel !== 'shell') continue; // only sub-classify the shell bucket

  const subName = classifyShellSubChunk(file);

  if (!shellSubChunkMap.has(subName)) {
    shellSubChunkMap.set(subName, { name: subName, files: [], sizeBytes: 0, gzipBytes: 0 });
  }
  const sub = shellSubChunkMap.get(subName);
  sub.files.push(file);
  sub.sizeBytes += rawSize;
}

for (const sub of shellSubChunkMap.values()) {
  let total = 0;
  for (const file of sub.files) {
    total += await gzipSize(join(assetsDir, file));
  }
  sub.gzipBytes = total;
}

const shellChunk = chunkMap.get('shell');
if (shellChunk) {
  shellChunk.subChunks = Array.from(shellSubChunkMap.values())
    .sort((a, b) => b.sizeBytes - a.sizeBytes);
}

// ── write output ─────────────────────────────────────────────────────────────
const stats = {
  generatedAt: new Date().toISOString(),
  chunks: Array.from(chunkMap.values())
    .sort((a, b) => b.sizeBytes - a.sizeBytes),
};

writeFileSync(outputPath, JSON.stringify(stats, null, 2));

console.log('[bundle-stats] Written to public/bundle-stats.json');
console.log('');
const colW = Math.max(...stats.chunks.map(c => c.name.length));
for (const c of stats.chunks) {
  const raw  = (c.sizeBytes  / 1024).toFixed(1).padStart(7);
  const gz   = (c.gzipBytes  / 1024).toFixed(1).padStart(7);
  const bar  = '█'.repeat(Math.round(c.gzipBytes / 1024 / 2));
  console.log(`  ${c.name.padEnd(colW)}  ${raw} kB raw  ${gz} kB gz  ${bar}`);
}
