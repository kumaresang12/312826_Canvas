export type AppLocale = 'en' | 'fr';

export const SUPPORTED_LOCALES: readonly AppLocale[] = ['en', 'fr'] as const;

export const DEFAULT_LOCALE: AppLocale = 'en';

export const LOCALE_STORAGE_KEY = 'app-locale';
