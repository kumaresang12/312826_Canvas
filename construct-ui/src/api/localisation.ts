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

/**
 * Converts the flat dot-notation API format into a namespace map for i18next.
 *
 * Input:  { "construct.common.footer.copyright": "© 2026 Accenture" }
 * Output: { construct: { common: { footer: { copyright: "© 2026 Accenture" } } } }
 */
export function transformLocaleResponse(
  raw: Record<string, string>,
): Record<string, Record<string, unknown>> {
  const namespaces: Record<string, Record<string, unknown>> = {};

  for (const [flatKey, value] of Object.entries(raw)) {
    const dotIndex = flatKey.indexOf('.');
    if (dotIndex === -1) continue;

    const namespace = flatKey.slice(0, dotIndex);
    const restPath = flatKey.slice(dotIndex + 1).split('.');

    if (!namespaces[namespace]) namespaces[namespace] = {};
    setNested(namespaces[namespace], restPath, value);
  }

  return namespaces;
}

function setNested(obj: Record<string, unknown>, path: string[], value: string): void {
  const [head, ...rest] = path;
  if (rest.length === 0) {
    obj[head] = value;
    return;
  }
  if (typeof obj[head] !== 'object' || obj[head] === null) {
    obj[head] = {};
  }
  setNested(obj[head] as Record<string, unknown>, rest, value);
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
