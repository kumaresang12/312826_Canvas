import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(__dirname, '..');

const files = process.argv.slice(2).map((f) => path.resolve(webRoot, f.replace(/^web\//, '')));

function convertKey(key) {
  if (!key || key.includes('?.')) return key;
  if (!key.includes('.')) return key;

  if (key.includes('${')) {
    const parts = key.split(/(\$\{[^}]+\})/);
    const converted = parts
      .map((part) => {
        if (part.startsWith('${')) return part;
        return part.split('.').filter(Boolean).join('?.');
      })
      .filter((part) => part.length > 0);
    return converted.join('?.');
  }

  return key.split('.').join('?.');
}

function transformContent(content) {
  let result = content;

  // t('key'), tPages("key"), i18n.t(`key`)
  result = result.replace(
    /\b(t[A-Z][a-zA-Z]*|t|i18n\.t)\s*\(\s*(['"`])([^'"`]+)\2/g,
    (match, fn, quote, key) => {
      const converted = convertKey(key);
      return converted === key ? match : `${fn}(${quote}${converted}${quote}`;
    },
  );

  // textKey="loading.default" / textKey={'loading.default'}
  result = result.replace(
    /\b(textKey|labelKey|tabTitleKey)\s*=\s*(['"])([^'"]+)\2/g,
    (match, prop, quote, key) => {
      const converted = convertKey(key);
      return converted === key ? match : `${prop}=${quote}${converted}${quote}`;
    },
  );

  // labelKey: 'agents.status.ready'
  result = result.replace(
    /\b(labelKey|tabTitleKey)\s*:\s*(['"])([^'"]+)\2/g,
    (match, prop, quote, key) => {
      const converted = convertKey(key);
      return converted === key ? match : `${prop}: ${quote}${converted}${quote}`;
    },
  );

  // I18N key maps handled via labelKey / tabTitleKey patterns above.

  return result;
}

let changedCount = 0;

for (const filePath of files) {
  if (!fs.existsSync(filePath)) {
    console.warn(`skip missing: ${filePath}`);
    continue;
  }

  const original = fs.readFileSync(filePath, 'utf8');
  const updated = transformContent(original);

  if (updated !== original) {
    fs.writeFileSync(filePath, updated, 'utf8');
    changedCount += 1;
    console.log(`updated: ${path.relative(webRoot, filePath)}`);
  }
}

console.log(`Done. ${changedCount} file(s) updated.`);
