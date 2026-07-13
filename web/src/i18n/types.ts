export type AppLocale = 'en' | 'fr' | 'es' | 'de' | 'it' | 'ar' | 'ja' | 'ko';

export const SUPPORTED_LOCALES: readonly AppLocale[] = [
  'en',
  'fr',
  'es',
  'de',
  'it',
  'ar',
  'ja',
  'ko',
] as const;

export const DEFAULT_LOCALE: AppLocale = 'en';

export const LOCALE_STORAGE_KEY = 'app-locale';
