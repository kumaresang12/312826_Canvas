import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, '../src/i18n/locales');
const sourceLocale = 'en';
const targetLocales = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--') && !arg.includes('.json'));
const onlyFiles = process.argv
  .filter((arg) => arg.endsWith('.json'))
  .map((arg) => (arg.includes('/') ? path.basename(arg) : arg));
const MAX_CHUNK_CHARS = 2000;
const DELIMITER = '\u241E\u241F\u241E';
const LOCALE_CODES = new Set(['en', 'fr', 'es', 'de', 'it', 'ar', 'ja', 'ko']);
const PLACEHOLDER_TOKEN_PREFIX = '__I18N_PH_';

if (targetLocales.length === 0) {
  console.error('Usage: node translate-locale-files.mjs <it|ar|ja|ko> [...]');
  process.exit(1);
}

function protectPlaceholders(text) {
  const placeholders = [];
  const protectedText = text.replace(/\{\{[^}]+\}\}|<\/?[^>]+>/g, (match) => {
    const token = `${PLACEHOLDER_TOKEN_PREFIX}${placeholders.length}__`;
    placeholders.push(match);
    return token;
  });
  return { protectedText, placeholders };
}

function restorePlaceholders(text, placeholders) {
  return placeholders.reduce(
    (result, placeholder, index) =>
      result.replaceAll(`${PLACEHOLDER_TOKEN_PREFIX}${index}__`, placeholder),
    text,
  );
}

function shouldSkipTranslation(keyPath, value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return true;
  }

  const segments = keyPath.split('.');
  const lastKey = segments[segments.length - 1];
  return segments[0] === 'language' && LOCALE_CODES.has(lastKey);
}

function collectEntries(value, keyPath = '', out = []) {
  if (typeof value === 'string') {
    if (!shouldSkipTranslation(keyPath, value)) {
      out.push({ keyPath, value });
    }
    return out;
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value)) {
      collectEntries(nested, keyPath ? `${keyPath}.${key}` : key, out);
    }
  }

  return out;
}

function applyTranslations(value, keyPath, translatedByPath) {
  if (typeof value === 'string') {
    return translatedByPath.get(keyPath) ?? value;
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const next = {};
    for (const [key, nested] of Object.entries(value)) {
      const nextPath = keyPath ? `${keyPath}.${key}` : key;
      next[key] = applyTranslations(nested, nextPath, translatedByPath);
    }
    return next;
  }

  return value;
}

async function translateText(text, targetLang) {
  const { protectedText, placeholders } = protectPlaceholders(text);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${targetLang}&dt=t&q=${encodeURIComponent(protectedText)}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Translate API failed (${response.status}) for ${targetLang}`);
  }

  const payload = await response.json();
  const raw = (payload?.[0] ?? []).map((part) => part?.[0] ?? '').join('');
  return restorePlaceholders(raw, placeholders);
}

async function translateEntries(entries, targetLang) {
  const chunks = [];
  let current = [];
  let currentLength = 0;

  for (const entry of entries) {
    const nextLength = currentLength + entry.value.length + DELIMITER.length;
    if (current.length > 0 && nextLength > MAX_CHUNK_CHARS) {
      chunks.push(current);
      current = [];
      currentLength = 0;
    }
    current.push(entry);
    currentLength += entry.value.length + DELIMITER.length;
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  const translatedByPath = new Map();

  for (const chunk of chunks) {
    const joined = chunk.map((entry) => entry.value).join(DELIMITER);
    const translatedJoined = await translateText(joined, targetLang);
    let translatedParts = translatedJoined.split(DELIMITER);

    if (translatedParts.length !== chunk.length) {
      translatedParts = [];
      for (const entry of chunk) {
        translatedParts.push(await translateText(entry.value, targetLang));
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }

    chunk.forEach((entry, index) => {
      translatedByPath.set(entry.keyPath, translatedParts[index]);
    });

    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  return translatedByPath;
}

async function translateLocaleFile(fileName, targetLang) {
  const sourcePath = path.join(localesDir, sourceLocale, fileName);
  const targetPath = path.join(localesDir, targetLang, fileName);
  const sourceJson = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
  const existingJson = fs.existsSync(targetPath)
    ? JSON.parse(fs.readFileSync(targetPath, 'utf8'))
    : null;

  const entries = collectEntries(sourceJson);
  if (entries.length === 0) {
    fs.writeFileSync(targetPath, `${JSON.stringify(sourceJson, null, 2)}\n`, 'utf8');
    console.log(`skipped ${targetLang}/${fileName} (no translatable strings)`);
    return;
  }

  const translatedByPath = await translateEntries(entries, targetLang);

  let outputJson = applyTranslations(sourceJson, '', translatedByPath);

  if (existingJson?.language) {
    outputJson = {
      ...outputJson,
      language: existingJson.language,
    };
  }

  fs.writeFileSync(targetPath, `${JSON.stringify(outputJson, null, 2)}\n`, 'utf8');
  console.log(`translated ${targetLang}/${fileName} (${entries.length} strings)`);
}

async function main() {
  const files = (onlyFiles.length > 0 ? onlyFiles : fs
    .readdirSync(path.join(localesDir, sourceLocale)))
    .filter((name) => name.endsWith('.json'));

  for (const targetLang of targetLocales) {
    console.log(`\n=== ${targetLang} ===`);
    for (const fileName of files) {
      await translateLocaleFile(fileName, targetLang);
    }
  }

  console.log('\nDone.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
