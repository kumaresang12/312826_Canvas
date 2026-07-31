import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, '../src/i18n/locales');

function readLocaleMap(filePath) {
  const source = fs.readFileSync(filePath, 'utf8');
  const match = source.match(/=\s*(\{[\s\S]*\})\s+as const;/);
  if (!match) {
    throw new Error(`Unable to parse locale map: ${filePath}`);
  }
  return JSON.parse(match[1]);
}

const enPath = path.join(localesDir, 'en', 'en.ts');
const en = readLocaleMap(enPath);
const enKeys = new Set(Object.keys(en));

const localeDirs = fs
  .readdirSync(localesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== 'en')
  .map((entry) => entry.name);

let hasMismatch = false;

for (const locale of localeDirs) {
  const localeFile = path.join(localesDir, locale, `${locale}.ts`);

  if (!fs.existsSync(localeFile)) {
    hasMismatch = true;
    console.log(`${locale}/${locale}.ts: missing file`);
    continue;
  }

  const translated = readLocaleMap(localeFile);
  const localeKeys = new Set(Object.keys(translated));
  const missing = [...enKeys].filter((key) => !localeKeys.has(key));
  const extra = [...localeKeys].filter((key) => !enKeys.has(key));

  if (missing.length || extra.length) {
    hasMismatch = true;
    console.log(`${locale}/${locale}.ts: missing=${missing.length}, extra=${extra.length}`);
    if (missing.length) console.log('  missing:', missing.slice(0, 5).join(', '));
    if (extra.length) console.log('  extra:', extra.slice(0, 5).join(', '));
  }
}

if (!hasMismatch) {
  console.log(`All locale files match en key structure (${localeDirs.join(', ')}).`);
}

process.exit(hasMismatch ? 1 : 0);
