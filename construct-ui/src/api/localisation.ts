import i18n from '@/i18n/config';
import {
  CONSTRUCT_MODULE,
  catalogToResources,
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
    .filter((locale) => locale.is_active)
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

  (globalThis as LocalisationGlobal).__CANVAS_INITIAL_LOCALE__ = selected;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(INITIAL_LOCALE_EVENT, {
        detail: { locale: selected },
      }),
    );
  }
  return selected;
}

function installCatalog(locale: AppLocale, catalog: LocaleCatalog): void {
  const resources = catalogToResources(catalog, 'value');
  for (const [namespace, bundle] of Object.entries(resources)) {
    if (!bundle || typeof bundle !== 'object') continue;
    i18n.addResourceBundle(locale, namespace, bundle, true, true);
  }
}

async function loadLocale(
  localeDefinition: LocalisationManifestLocale,
): Promise<void> {
  const locale = asSupportedLocale(localeDefinition.code);
  if (!locale || !localeDefinition.is_active || !localeDefinition.url) return;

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
  if (catalogs.length === 0) {
    throw new Error(
      `Locale ${localeDefinition.code} did not contain a valid catalog`,
    );
  }
  catalogs.forEach((catalog) => installCatalog(locale, catalog));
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

  const results = await Promise.allSettled(payload.locales.map(loadLocale));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.warn(
        `[i18n] Failed to load ${payload.locales[index]?.code ?? 'unknown'} locale:`,
        result.reason,
      );
    }
  });

  const activeLocales = payload.locales.filter(
    (locale) => locale.is_active && asSupportedLocale(locale.code),
  );
  for (const displayLocale of activeLocales) {
    const displayCode = asSupportedLocale(displayLocale.code);
    if (!displayCode) continue;
    i18n.addResourceBundle(
      displayCode,
      'common',
      {
        language: Object.fromEntries(
          activeLocales.map((locale) => [locale.code, locale.label]),
        ),
      },
      true,
      true,
    );
  }

  (globalThis as LocalisationGlobal).__CANVAS_LOCALISATION_MANIFEST__ = payload;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LOCALISATION_MANIFEST_EVENT, { detail: payload }),
    );
  }

  // Notify react-i18next after replacing bundles for the currently selected locale.
  await i18n.changeLanguage(i18n.language);
  return payload;
}
