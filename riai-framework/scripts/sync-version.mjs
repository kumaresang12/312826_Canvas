#!/usr/bin/env node
// Stamps a single version into all four core @canvas/* package.json files.
// pnpm handles workspace:* → actual-version replacement at publish time,
// but we need the version fields in sync before pnpm pack creates the tarballs.
//
// Usage: node scripts/sync-version.mjs 0.2.0

import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

const CORE_PACKAGES = [
  'packages/shell-contracts',
  'packages/ui',
  'packages/federation',
  'packages/shell',
];

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+/.test(version)) {
  console.error('Usage: node scripts/sync-version.mjs <semver>  (e.g. 0.2.0)');
  process.exit(1);
}

for (const pkg of CORE_PACKAGES) {
  const pkgPath = resolve(root, pkg, 'package.json');
  const json = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const prev = json.version;
  json.version = version;
  writeFileSync(pkgPath, JSON.stringify(json, null, 2) + '\n');
  console.log(`  ${json.name}  ${prev} → ${version}`);
}

console.log(`\n✅ All core packages synced to ${version}`);
