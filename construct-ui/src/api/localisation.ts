import i18n from '@/i18n/config';
import {
  CONSTRUCT_MODULE,
  catalogToResources,
  flatLocaleToResources,
  type FlatLocale,
  type LocaleCatalog,
} from '@/i18n/catalog';
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '@/i18n/types';

const DEFAULT_MANIFEST_URL =
  '/riai/cp-superadmin-backend/v1/localisation/manifest';
export const LOCALISATION_MANIFEST_EVENT =
  'canvas-localisation-manifest-loaded';
export const INITIAL_LOCALE_EVENT = 'canvas-initial-locale-resolved';
export const INITIAL_LOCALE_FAILED_EVENT = 'canvas-initial-locale-failed';
const loadedLocaleVersions = new Set<string>();

export type LocalisationManifestLocale = {
  code: string;
  label: string;
  is_active: boolean;
  is_default: boolean;
  url: string | null;
};

export type LocalisationManifest = {
  current_version: string;
  published_at: string;
  published_by: string;
  default_locale: string;
  locales: LocalisationManifestLocale[];
};

type LocalisationGlobal = typeof globalThis & {
  __CANVAS_LOCALISATION_MANIFEST__?: LocalisationManifest;
  __CANVAS_INITIAL_LOCALE__?: AppLocale;
};

function getManifestUrl(): string {
  const config = (
    globalThis as {
      __CANVAS_CONFIG__?: Record<string, string>;
    }
  ).__CANVAS_CONFIG__;
  return (
    config?.VITE_LOCALISATION_MANIFEST_URL ??
    import.meta.env.VITE_LOCALISATION_MANIFEST_URL ??
    DEFAULT_MANIFEST_URL
  );
}

function isManifest(value: unknown): value is LocalisationManifest {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<LocalisationManifest>;
  return (
    typeof candidate.current_version === 'string' &&
    typeof candidate.default_locale === 'string' &&
    Array.isArray(candidate.locales)
  );
}

function isCatalog(value: unknown): value is LocaleCatalog {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<LocaleCatalog>;
  return (
    typeof candidate.module === 'string' &&
    Array.isArray(candidate.keys)
  );
}

function extractCatalogs(value: unknown): LocaleCatalog[] {
  const isConstructCatalog = (catalog: LocaleCatalog) =>
    catalog.module === CONSTRUCT_MODULE || catalog.module === 'construct-ui';
  if (isCatalog(value)) return isConstructCatalog(value) ? [value] : [];
  if (Array.isArray(value)) return value.filter(isCatalog).filter(isConstructCatalog);
  if (value && typeof value === 'object') {
    const modules = (value as { modules?: unknown }).modules;
    if (Array.isArray(modules)) {
      return modules.filter(isCatalog).filter(isConstructCatalog);
    }
  }
  return [];
}

function asSupportedLocale(code: string): AppLocale | null {
  const normalized = code.trim().split(/[-_]/)[0]?.toLowerCase() as AppLocale;
  return SUPPORTED_LOCALES.includes(normalized) ? normalized : null;
}

export function applyInitialLocalePreference(
  preferredLanguage: string | null | undefined,
  manifest: LocalisationManifest,
): AppLocale {
  const activeLocales = manifest.locales
    .filter((locale) => locale.is_active && Boolean(locale.url))
    .map((locale) => ({
      ...locale,
      normalizedCode: asSupportedLocale(locale.code),
    }))
    .filter(
      (locale): locale is typeof locale & { normalizedCode: AppLocale } =>
        locale.normalizedCode !== null,
    );

  const preferred = preferredLanguage
    ? asSupportedLocale(preferredLanguage)
    : null;
  const selected =
    activeLocales.find(({ normalizedCode }) => normalizedCode === preferred)
      ?.normalizedCode ??
    activeLocales.find(({ is_default }) => is_default)?.normalizedCode ??
    activeLocales.find(
      ({ normalizedCode }) =>
        normalizedCode === asSupportedLocale(manifest.default_locale),
    )?.normalizedCode ??
    activeLocales[0]?.normalizedCode ??
    DEFAULT_LOCALE;

  return selected;
}

export function reportInitialLocaleFailure(error: unknown): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(INITIAL_LOCALE_FAILED_EVENT, { detail: { error } }),
    );
  }
}

function installResources(
  locale: AppLocale,
  resources: ReturnType<typeof catalogToResources>,
): void {
  for (const [namespace, bundle] of Object.entries(resources)) {
    if (!bundle || typeof bundle !== 'object') continue;
    i18n.addResourceBundle(locale, namespace, bundle, true, true);
  }
}

function isFlatLocale(value: unknown): value is FlatLocale {
  const entries =
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.entries(value as Record<string, unknown>)
      : [];
  return (
    entries.length > 0 &&
    entries.every(
      ([key, translation]) =>
        (key.startsWith(`${CONSTRUCT_MODULE}.`) ||
          key.startsWith('construct-ui.')) &&
        typeof translation === 'string',
    )
  );
}

function normalizeFlatLocale(locale: FlatLocale): FlatLocale {
  return Object.fromEntries(
    Object.entries(locale).map(([key, value]) => [
      key.replace(/^construct-ui\./, `${CONSTRUCT_MODULE}.`),
      value,
    ]),
  );
}

async function loadLocale(
  localeDefinition: LocalisationManifestLocale,
  manifestVersion: string,
): Promise<void> {
  const locale = asSupportedLocale(localeDefinition.code);
  if (!locale || !localeDefinition.is_active) {
    throw new Error(`Locale ${localeDefinition.code} is not active or supported`);
  }
  if (!localeDefinition.url) {
    throw new Error(`Locale ${localeDefinition.code} has no translation URL`);
  }
  const cacheKey = `${manifestVersion}:${locale}`;
  if (loadedLocaleVersions.has(cacheKey)) return;

  const response = await fetch(localeDefinition.url, {
    method: 'GET',
    credentials: 'omit',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(
      `GET locale ${localeDefinition.code} failed: ${response.status}`,
    );
  }

  const payload: unknown = await response.json();
  const catalogs = extractCatalogs(payload);
  if (catalogs.length > 0) {
    catalogs.forEach((catalog) =>
      installResources(locale, catalogToResources(catalog, 'value')),
    );
  } else if (isFlatLocale(payload)) {
    installResources(
      locale,
      flatLocaleToResources(normalizeFlatLocale(payload)),
    );
  } else {
    throw new Error(
      `Locale ${localeDefinition.code} did not contain a valid translation map`,
    );
  }
  loadedLocaleVersions.add(cacheKey);
}

function installManifestLabels(manifest: LocalisationManifest): void {
  const activeLocales = manifest.locales.filter(
    (locale) =>
      locale.is_active &&
      Boolean(locale.url) &&
      asSupportedLocale(locale.code),
  );
  const labels = {
    language: Object.fromEntries(
      activeLocales.map((locale) => [locale.code, locale.label]),
    ),
  };
  for (const displayLocale of activeLocales) {
    const displayCode = asSupportedLocale(displayLocale.code);
    if (displayCode) {
      i18n.addResourceBundle(displayCode, 'common', labels, true, true);
    }
  }
}

export async function activateLocalisationLocale(
  localeCode: string,
  manifest = (globalThis as LocalisationGlobal)
    .__CANVAS_LOCALISATION_MANIFEST__,
): Promise<AppLocale> {
  if (!manifest) throw new Error('Localisation manifest has not loaded');
  const locale = asSupportedLocale(localeCode);
  const localeDefinition = manifest.locales.find(
    (item) =>
      item.is_active && asSupportedLocale(item.code) === locale,
  );
  if (!locale || !localeDefinition) {
    throw new Error(`Locale ${localeCode} is not active or supported`);
  }

  const fallbackDefinition =
    manifest.locales.find(
      (item) => item.is_active && item.is_default && Boolean(item.url),
    ) ??
    manifest.locales.find(
      (item) =>
        item.is_active &&
        Boolean(item.url) &&
        asSupportedLocale(item.code) ===
          asSupportedLocale(manifest.default_locale),
    );
  const definitions = fallbackDefinition &&
    fallbackDefinition.code !== localeDefinition.code
    ? [fallbackDefinition, localeDefinition]
    : [localeDefinition];
  await Promise.all(
    definitions.map((item) => loadLocale(item, manifest.current_version)),
  );
  installManifestLabels(manifest);
  await i18n.changeLanguage(locale);

  (globalThis as LocalisationGlobal).__CANVAS_INITIAL_LOCALE__ = locale;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(INITIAL_LOCALE_EVENT, {
        detail: { locale },
      }),
    );
  }
  return locale;
}

export async function syncLocalisationResources(): Promise<LocalisationManifest> {
  const response = await fetch(getManifestUrl(), {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Skip-Sso-Redirect': '1',
    },
  });
  if (!response.ok) {
    throw new Error(`GET localisation manifest failed: ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (!isManifest(payload)) {
    throw new Error('Localisation manifest response is invalid');
  }

  installManifestLabels(payload);

  (globalThis as LocalisationGlobal).__CANVAS_LOCALISATION_MANIFEST__ = payload;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LOCALISATION_MANIFEST_EVENT, { detail: payload }),
    );
  }
  return payload;
}
