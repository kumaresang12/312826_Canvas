import type { AppLocale } from './types';

const DATE_LOCALE_BY_APP_LOCALE: Record<AppLocale, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  it: 'it-IT',
  ar: 'ar-SA',
  ja: 'ja-JP',
  ko: 'ko-KR',
  pt: 'pt-PT',
  cs: 'cs-CZ',
  hu: 'hu-HU',
  zh: 'zh-CN',
};

export function getDateLocale(language: string): string {
  const locale = language.split('-')[0] as AppLocale;
  return DATE_LOCALE_BY_APP_LOCALE[locale] ?? DATE_LOCALE_BY_APP_LOCALE.en;
}
