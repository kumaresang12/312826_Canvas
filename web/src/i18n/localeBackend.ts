import type { BackendModule, ReadCallback } from 'i18next';

// Override per environment via VITE_LOCALE_BASE_URL.
// URL pattern: {base}/{lang}.json  e.g. .../v20260730182537/fr.json
const BASE_URL =
  (import.meta.env.VITE_LOCALE_BASE_URL as string | undefined) ??
  'https://dev01-minio.riai-le.accenture.com/controlplane-bucket/localisation/v20260730182537';

export function buildLocaleUrl(lang: string): string {
  return `${BASE_URL}/${lang}.json`;
}

// The API returns a flat key-value map: { "construct.namespace.key": "value", ... }
const CATALOG_PREFIX = 'construct.';

function setNestedValue(obj: Record<string, unknown>, path: string[], value: string): void {
  let cursor: Record<string, unknown> = obj;
  for (let i = 0; i < path.length - 1; i++) {
    const seg = path[i];
    if (typeof cursor[seg] !== 'object' || cursor[seg] === null) {
      cursor[seg] = {};
    }
    cursor = cursor[seg] as Record<string, unknown>;
  }
  cursor[path[path.length - 1]] = value;
}

function flatCatalogToResources(flat: Record<string, string>): Record<string, unknown> {
  const resources: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (!key.startsWith(CATALOG_PREFIX) || typeof value !== 'string') continue;
    setNestedValue(resources, key.slice(CATALOG_PREFIX.length).split('.'), value);
  }
  return resources;
}

// i18next calls read() once per namespace for the same language file.
// We fetch the file once and cache the parsed resources to avoid N API calls.
const resourceCache = new Map<string, Record<string, unknown>>();
const pendingLoads = new Map<string, Promise<Record<string, unknown>>>();

function loadLanguage(lang: string): Promise<Record<string, unknown>> {
  if (resourceCache.has(lang)) {
    return Promise.resolve(resourceCache.get(lang)!);
  }

  if (!pendingLoads.has(lang)) {
    const load = fetch(buildLocaleUrl(lang))
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Locale fetch failed [${lang}]: ${res.status} ${res.statusText}`);
        }
        return res.json() as Promise<Record<string, string>>;
      })
      .then((flat) => {
        const resources = flatCatalogToResources(flat);
        resourceCache.set(lang, resources);
        pendingLoads.delete(lang);
        return resources;
      })
      .catch((err: Error) => {
        pendingLoads.delete(lang);
        throw err;
      });

    pendingLoads.set(lang, load);
  }

  return pendingLoads.get(lang)!;
}

const LocaleApiBackend: BackendModule = {
  type: 'backend',
  init() {},
  read(language: string, namespace: string, callback: ReadCallback) {
    loadLanguage(language)
      .then((resources) => {
        callback(null, (resources[namespace] as Record<string, unknown>) ?? {});
      })
      .catch((err: Error) => {
        callback(err, null);
      });
  },
};

export default LocaleApiBackend;
