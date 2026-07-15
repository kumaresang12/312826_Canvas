export type AppLocale = 'en' | 'fr' | 'es' | 'de' | 'it' | 'ar' | 'ja' | 'ko' | 'pt' | 'cs' | 'hu' | 'zh';

export const SUPPORTED_LOCALES: readonly AppLocale[] = [
  'en',
  'fr',
  // 'es',  // Spanish
  'de', 
  'it',
  // 'ar',   // Arabic
  'ja',
  // 'ko',  // Korean
  'pt',
  'cs',
  'hu',
  'zh',
] as const;

export const DEFAULT_LOCALE: AppLocale = 'en';

export const LOCALE_STORAGE_KEY = 'app-locale';
