import type { ResourceLanguage } from 'i18next';

export const CONSTRUCT_MODULE = 'construct';

export const LOCALE_TRANSLATION_FIELDS = {
  en: 'value',
  fr: 'value',
  es: 'value',
  de: 'value',
  it: 'value',
  ar: 'value',
  ja: 'value',
  ko: 'value',
  pt: 'value',
  cs: 'value',
  hu: 'value',
  zh: 'value',
} as const;

export type LocaleCatalogEntry = {
  key: string;
  original_key?: string;
  feature: string;
  feature_name: string;
  description: string;
  [translationField: string]: string | undefined;
};

export type LocaleCatalog = {
  module: string;
  module_name: string;
  description: string;
  keys: LocaleCatalogEntry[];
};

export type FlatLocale = Record<string, string>;

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function setResourceValue(
  root: Record<string, unknown>,
  path: string[],
  value: string,
): void {
  let cursor: Record<string, unknown> | unknown[] = root;

  path.forEach((segment, index) => {
    const isLast = index === path.length - 1;
    const key: string | number = /^\d+$/.test(segment)
      ? Number(segment)
      : segment;
    const container = cursor as unknown as Record<
      string | number,
      unknown
    >;

    if (isLast) {
      container[key] = value;
      return;
    }

    const nextIsArray = /^\d+$/.test(path[index + 1] ?? '');
    const current = container[key];
    if (
      current === null ||
      typeof current !== 'object' ||
      (nextIsArray && !Array.isArray(current))
    ) {
      container[key] = nextIsArray ? [] : {};
    }
    cursor = container[key] as
      | Record<string, unknown>
      | unknown[];
  });
}

export function catalogToResources(
  catalog: LocaleCatalog,
  translationField: string,
): ResourceLanguage {
  const resources: Record<string, unknown> = {};
  const prefix = `${catalog.module}.`;

  for (const entry of catalog.keys) {
    const resourceKey = entry.original_key ?? entry.key;
    if (!resourceKey.startsWith(prefix)) {
      continue;
    }
    const value = entry[translationField];
    if (typeof value !== 'string') {
      continue;
    }
    setResourceValue(
      resources,
      resourceKey.slice(prefix.length).split('.').map(decodeSegment),
      value,
    );
  }

  return resources as ResourceLanguage;
}

export function flatLocaleToResources(
  locale: FlatLocale,
  module = CONSTRUCT_MODULE,
): ResourceLanguage {
  const resources: Record<string, unknown> = {};
  const prefix = `${module}.`;

  for (const [key, value] of Object.entries(locale)) {
    if (!key.startsWith(prefix) || typeof value !== 'string') continue;
    setResourceValue(
      resources,
      key.slice(prefix.length).split('.').map(decodeSegment),
      value,
    );
  }

  return resources as ResourceLanguage;
}
