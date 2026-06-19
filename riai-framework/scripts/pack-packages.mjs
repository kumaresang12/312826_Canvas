#!/usr/bin/env node
// Local simulation of canvas-packages.yml.
// Mirrors the workflow jobs so you can verify the full pipeline before CI runs it.
//
// Usage:
//   pnpm packages:pack                                       — build + pack tarballs only
//   pnpm packages:ci                                         — typecheck + test + build + pack
//   pnpm packages:ci -- --version 0.0.1-alpha.1             — with version sync
//   pnpm packages:ci -- --version 0.0.1-alpha.1 --dry-run   — + npm publish --dry-run (validates tarball, no network)
//
// Output: canvas-framework/dist/packages/*.tgz
// Each tarball is the exact artifact that would be uploaded to the registry.
// pnpm pack replaces workspace:* with the resolved version automatically.

import { execSync } from 'child_process';
import { mkdirSync, rmSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'dist/packages');

const args = process.argv.slice(2);
const versionIdx = args.indexOf('--version');
const version = versionIdx !== -1 ? args[versionIdx + 1] : null;
const withChecks = args.includes('--checks');
const dryRun = args.includes('--dry-run');

const PACKAGES = [
  { name: '@riai/canvas-contracts', dir: 'packages/shell-contracts' },
  { name: '@riai/canvas-ui',        dir: 'packages/ui' },
  { name: '@riai/canvas-federation',dir: 'packages/federation' },
  { name: '@riai/canvas-shell',     dir: 'packages/shell' },
];

function run(cmd) {
  console.log(`  $ ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: ROOT });
}

function step(label) {
  const bar = '─'.repeat(56);
  console.log(`\n┌${bar}┐`);
  console.log(`│  ${label.padEnd(54)}│`);
  console.log(`└${bar}┘`);
}

// ──────────────────────────────────────────────────────────
// Step 1: version sync (optional)
// ──────────────────────────────────────────────────────────
if (version) {
  step(`Sync version → ${version}`);
  run(`node scripts/sync-version.mjs ${version}`);
} else {
  step('Version: keeping current package.json versions');
  console.log('  (pass -- --version x.y.z to override)\n');
}

// ──────────────────────────────────────────────────────────
// Step 2: typecheck + test  (only when --checks flag is set)
// ──────────────────────────────────────────────────────────
if (withChecks) {
  step('Type check (publishable packages)');
  for (const { name } of PACKAGES) {
    run(`pnpm --filter ${name} typecheck`);
  }

  step('Test suite');
  run('pnpm test');
}

// ──────────────────────────────────────────────────────────
// Step 3: build (dependency order: contracts → ui → federation → shell)
// ──────────────────────────────────────────────────────────
step('Build packages');
for (const { name } of PACKAGES) {
  run(`pnpm --filter ${name} build`);
}

// ──────────────────────────────────────────────────────────
// Step 4: pack to tarballs
// pnpm pack must run from inside each package dir (no --filter support).
// workspace:* deps in @canvas/shell are replaced with the real version automatically.
// ──────────────────────────────────────────────────────────
step(`Pack tarballs → dist/packages/`);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const { dir } of PACKAGES) {
  execSync(`pnpm pack --pack-destination "${OUT}"`, {
    stdio: 'inherit',
    cwd: resolve(ROOT, dir),
  });
}

const tarballs = readdirSync(OUT).filter(f => f.endsWith('.tgz'));
console.log('\n  📦 Created:');
tarballs.forEach(f => console.log(`     dist/packages/${f}`));

// ──────────────────────────────────────────────────────────
// Step 5: npm publish --dry-run  (optional — validates, no network)
// Mirrors exactly what the publish job does, minus the actual upload.
// ──────────────────────────────────────────────────────────
if (dryRun) {
  step('npm publish --dry-run (validates tarballs, no registry needed)');
  for (const f of tarballs) {
    run(`npm publish --dry-run dist/packages/${f}`);
  }
}

// ──────────────────────────────────────────────────────────
// Summary
// ──────────────────────────────────────────────────────────
const bar = '═'.repeat(58);
console.log(`\n╔${bar}╗`);
console.log(`║  ✅ Done                                                  ║`);
console.log(`╠${bar}╣`);
console.log(`║  To install locally in another project (e.g. UMP):       ║`);
console.log(`╚${bar}╝\n`);
tarballs.forEach(f => console.log(`  pnpm add ${OUT}/${f}`));
console.log('');
