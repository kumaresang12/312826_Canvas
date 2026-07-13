import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, '../src/i18n/locales');

function collectKeys(value, prefix = '') {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return [prefix];
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const next = prefix ? `${prefix}.${key}` : key;
    return collectKeys(nested, next);
  });
}

const enDir = path.join(localesDir, 'en');
const localeDirs = fs
  .readdirSync(localesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== 'en')
  .map((entry) => entry.name);

let hasMismatch = false;

for (const locale of localeDirs) {
  const localeDir = path.join(localesDir, locale);

  for (const file of fs.readdirSync(enDir).filter((name) => name.endsWith('.json'))) {
    const en = JSON.parse(fs.readFileSync(path.join(enDir, file), 'utf8'));
    const localeFile = path.join(localeDir, file);

    if (!fs.existsSync(localeFile)) {
      hasMismatch = true;
      console.log(`${locale}/${file}: missing file`);
      continue;
    }

    const translated = JSON.parse(fs.readFileSync(localeFile, 'utf8'));
    const enKeys = new Set(collectKeys(en));
    const localeKeys = new Set(collectKeys(translated));
    const missing = [...enKeys].filter((key) => !localeKeys.has(key));
    const extra = [...localeKeys].filter((key) => !enKeys.has(key));

    if (missing.length || extra.length) {
      hasMismatch = true;
      console.log(`${locale}/${file}: missing=${missing.length}, extra=${extra.length}`);
      if (missing.length) console.log('  missing:', missing.slice(0, 5).join(', '));
      if (extra.length) console.log('  extra:', extra.slice(0, 5).join(', '));
    }
  }
}

if (!hasMismatch) {
  console.log(`All locale files match en key structure (${localeDirs.join(', ')}).`);
}

process.exit(hasMismatch ? 1 : 0);
