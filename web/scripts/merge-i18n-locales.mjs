/**
 * Merge per-namespace locale JSON files into one file per language folder.
 *
 * Input:  web/src/i18n/locales/{lang}/{namespace}.json
 * Output: web/src/i18n/locales/{lang}/{lang}.json
 *
 * Usage: node scripts/merge-i18n-locales.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../src/i18n/locales');

/** Stable namespace order matching web/src/i18n/config.ts `ns` list. */
const NAMESPACE_ORDER = [
  'common',
  'dashboard',
  'navigation',
  'sidebar',
  'status',
  'emptyState',
  'agentCreation',
  'collaboration',
  'dialogs',
  'tooltips',
  'canvas',
  'chat',
  'journey',
  'notifications',
  'help',
  'project',
  'pages',
  'mcp',
];

function mergeLocale(lang) {
  const langDir = path.join(LOCALES_DIR, lang);
  if (!fs.statSync(langDir).isDirectory()) {
    return;
  }

  const merged = {};
  const missing = [];

  for (const ns of NAMESPACE_ORDER) {
    const nsPath = path.join(langDir, `${ns}.json`);
    if (!fs.existsSync(nsPath)) {
      missing.push(ns);
      continue;
    }
    merged[ns] = JSON.parse(fs.readFileSync(nsPath, 'utf8'));
  }

  // Include any extra namespace files not in the ordered list (except the target).
  const extras = fs
    .readdirSync(langDir)
    .filter((name) => name.endsWith('.json') && name !== `${lang}.json`)
    .map((name) => name.replace(/\.json$/, ''))
    .filter((ns) => !NAMESPACE_ORDER.includes(ns))
    .sort();

  for (const ns of extras) {
    const nsPath = path.join(langDir, `${ns}.json`);
    merged[ns] = JSON.parse(fs.readFileSync(nsPath, 'utf8'));
  }

  const outPath = path.join(langDir, `${lang}.json`);
  fs.writeFileSync(outPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');

  const nsCount = Object.keys(merged).length;
  console.log(
    `merged ${lang}: ${nsCount} namespaces → ${path.relative(process.cwd(), outPath)}` +
      (missing.length ? ` (missing: ${missing.join(', ')})` : ''),
  );
}

function main() {
  if (!fs.existsSync(LOCALES_DIR)) {
    console.error(`Locales directory not found: ${LOCALES_DIR}`);
    process.exit(1);
  }

  const langs = fs
    .readdirSync(LOCALES_DIR)
    .filter((name) => fs.statSync(path.join(LOCALES_DIR, name)).isDirectory())
    .sort();

  for (const lang of langs) {
    mergeLocale(lang);
  }
}

main();
