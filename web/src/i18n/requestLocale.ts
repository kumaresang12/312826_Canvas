import i18n from './config';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  type AppLocale,
} from './types';

function asSupportedLocale(value: string | null | undefined): AppLocale | null {
  if (!value) return null;
  const normalized = value.trim().split(/[-_]/)[0]?.toLowerCase() ?? '';
  return SUPPORTED_LOCALES.includes(normalized as AppLocale)
    ? (normalized as AppLocale)
    : null;
}

/**
 * Resolve the app locale for outbound API headers.
 * Prefers the header language picker value (`app-locale`), then i18n, then `en`.
 */
export function getRequestLocale(): AppLocale {
  if (typeof window !== 'undefined') {
    try {
      const stored = asSupportedLocale(localStorage.getItem(LOCALE_STORAGE_KEY));
      if (stored) return stored;
    } catch {
      // ignore storage access errors
    }
  }

  const fromI18n = asSupportedLocale(i18n.language);
  return fromI18n ?? DEFAULT_LOCALE;
}

/**
 * Bind selected app locale onto request headers so Accept-Language tracks the
 * UI language picker (overrides the browser default).
 */
export function applyLocaleHeaders(headers: Headers): void {
  const locale = getRequestLocale();
  // Always override browser default with the app selection.
  headers.set('Accept-Language', locale);
  headers.set('x-locale', locale);
}
