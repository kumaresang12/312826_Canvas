export interface LocaleEntry {
  code: string;
  label: string;
  is_active: boolean;
  is_default: boolean;
  url: string | null;
}

export interface LocalisationManifest {
  current_version: string;
  published_at: string;
  default_locale: string;
  locales: LocaleEntry[];
}

// Mirrors the LanguageOption shape from @riai/canvas-shell (introduced in the next
// framework release). Once that version is installed, import LanguageOption from there
// and remove this local definition.
export interface LanguageOption {
  code: string;
  label: string;
  flag?: string;
  source?:
    | { type: 'bundled' }
    | { type: 'loader'; load: () => Promise<Record<string, Record<string, unknown>>> };
}

export interface I18nResourceTarget {
  options?: {
    keySeparator?: string | false;
  };
  addResourceBundle: (
    language: string,
    namespace: string,
    resources: Record<string, unknown>,
    deep?: boolean,
    overwrite?: boolean,
  ) => unknown;
  changeLanguage: (language: string) => Promise<unknown>;
}

const MANIFEST_PATH = '/riai/cp-superadmin-backend/v1/localisation/manifest';

function resolveManifestUrl(): string {
  // In prod: VITE_CANVAS_API_URL is unset or same-origin — use a relative path.
  // In dev with bff-cookie: VITE_CANVAS_API_URL is e.g. https://dev01.riai-le.accenture.com/riai/canvas-backend.
  // new URL(absolutePath, base) keeps only the origin of `base` when the path starts with '/'.
  const apiUrl = (import.meta.env as Record<string, string | undefined>).VITE_CANVAS_API_URL;
  if (!apiUrl) return MANIFEST_PATH;
  try {
    return new URL(MANIFEST_PATH, apiUrl).href;
  } catch {
    return MANIFEST_PATH;
  }
}

export async function fetchLocalisationManifest(): Promise<LocalisationManifest> {
  const res = await fetch(resolveManifestUrl());
  if (!res.ok) throw new Error(`Localisation manifest fetch failed: ${res.status}`);
  return res.json() as Promise<LocalisationManifest>;
}

export async function fetchAndTransformLocale(
  url: string,
): Promise<Record<string, Record<string, unknown>>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Locale file fetch failed (${url}): ${res.status}`);
  const raw = (await res.json()) as Record<string, string>;
  return transformLocaleResponse(raw);
}

export async function installLanguageResources(
  targets: readonly I18nResourceTarget[],
  language: string,
  bundles: Record<string, Record<string, unknown>>,
): Promise<void> {
  for (const target of targets) {
    for (const [namespace, resources] of Object.entries(bundles)) {
      const compatibleResources =
        target.options?.keySeparator === '?.'
          ? resources
          : addQuestionSeparatorAliases(resources);
      target.addResourceBundle(
        language,
        namespace,
        compatibleResources,
        true,
        true,
      );
    }
  }
  await Promise.all(targets.map((target) => target.changeLanguage(language)));
}

function addQuestionSeparatorAliases(
  resources: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(resources)) {
    const clonedValue = Array.isArray(value)
      ? value.map((item) =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? addQuestionSeparatorAliases(item as Record<string, unknown>)
            : item,
        )
      : value && typeof value === 'object'
        ? addQuestionSeparatorAliases(value as Record<string, unknown>)
        : value;

    result[key] = clonedValue;
    if (clonedValue && typeof clonedValue === 'object') {
      result[`${key}?`] = clonedValue;
    }
  }

  return result;
}

/**
 * Converts the flat dot-notation API format into a namespace map for i18next.
 *
 * Input:  { "construct.common.footer.copyright": "© 2026 Accenture" }
 * Output: { common: { footer: { copyright: "© 2026 Accenture" } } }
 *
 * The construct/construct-ui module prefix is removed because its next segment
 * is the namespace consumed by the legacy UI. Framework keys such as
 * canvas-shell.* retain their first segment as the namespace.
 */
export function transformLocaleResponse(
  raw: Record<string, string>,
): Record<string, Record<string, unknown>> {
  const namespaces: Record<string, Record<string, unknown>> = {};

  for (const [flatKey, value] of Object.entries(raw)) {
    const segments = flatKey.split('.');
    if (segments.length < 2) continue;

    const moduleName = segments[0];
    const isConstructModule =
      moduleName === 'construct' || moduleName === 'construct-ui';
    const hasConstructNamespace = isConstructModule && segments.length >= 3;
    const namespace = hasConstructNamespace ? segments[1] : moduleName;
    const restPath = segments.slice(hasConstructNamespace ? 2 : 1);

    if (!namespaces[namespace]) namespaces[namespace] = {};
    setNested(namespaces[namespace], restPath, value);
  }

  return namespaces;
}

type NestedContainer = Record<string, unknown> | unknown[];

function isArrayIndex(segment: string): boolean {
  return /^\d+$/.test(segment);
}

function getNestedValue(
  container: NestedContainer,
  segment: string,
): unknown {
  return Array.isArray(container)
    ? container[Number(segment)]
    : container[segment];
}

function setNestedValue(
  container: NestedContainer,
  segment: string,
  value: unknown,
): void {
  if (Array.isArray(container)) {
    container[Number(segment)] = value;
  } else {
    container[segment] = value;
  }
}

function setNested(
  obj: NestedContainer,
  path: string[],
  value: string,
): void {
  const [head, ...rest] = path;
  if (rest.length === 0) {
    setNestedValue(obj, head, value);
    return;
  }

  const nextShouldBeArray = isArrayIndex(rest[0]);
  let child = getNestedValue(obj, head);
  if (
    typeof child !== 'object' ||
    child === null ||
    Array.isArray(child) !== nextShouldBeArray
  ) {
    child = nextShouldBeArray ? [] : {};
    setNestedValue(obj, head, child);
  }
  setNested(child as NestedContainer, rest, value);
}

/**
 * Maps a manifest response to the LanguageOption array for CanvasProvider.
 *
 * - Any active locale with a published URL gets a loader — including the default locale
 *   (English). The caller is responsible for eagerly invoking the default locale's loader
 *   on initial mount so that API translations are merged as overrides on top of the
 *   bundled code translations.
 * - The default locale with url: null (no API translation published yet) falls back to
 *   the bundled code translations only.
 * - Non-default locales with url: null (not yet published) are excluded entirely.
 */
export function buildLanguageOptions(manifest: LocalisationManifest): LanguageOption[] {
  return manifest.locales
    .filter((locale) => locale.is_active && (locale.is_default || locale.url !== null))
    .map((locale) => {
      if (locale.url === null) {
        return {
          code: locale.code,
          label: locale.label,
          source: { type: 'bundled' as const },
        };
      }
      const url = locale.url;
      return {
        code: locale.code,
        label: locale.label,
        source: {
          type: 'loader' as const,
          load: () => fetchAndTransformLocale(url),
        },
      };
    });
}
