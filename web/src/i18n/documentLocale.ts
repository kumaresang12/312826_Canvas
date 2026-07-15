import type { AppLocale } from './types';

/**
 * Locales that keep `lang="en"` on <html> so the browser does not swap in CJK/RTL
 * fonts or layout rules. Translations still load via i18next.
 */
const NEUTRAL_DOCUMENT_LANG_LOCALES = new Set<AppLocale>(['ja', 'ko', 'ar', 'zh']);

export function getDocumentHtmlLang(locale: AppLocale): string {
  return NEUTRAL_DOCUMENT_LANG_LOCALES.has(locale) ? 'en' : locale;
}

export function applyDocumentLocale(locale: AppLocale): void {
  if (typeof document === 'undefined') {
    return;
  }

  document.documentElement.lang = getDocumentHtmlLang(locale);
  document.documentElement.dir = 'ltr';
  document.documentElement.dataset.appLocale = locale;
}
