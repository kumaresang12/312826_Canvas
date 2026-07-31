import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import LocaleApiBackend from './localeBackend';
import { I18N_NAMESPACES } from './namespaces';
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, type AppLocale, SUPPORTED_LOCALES } from './types';
import { applyDocumentLocale } from './documentLocale';

function resolveInitialLocale(): AppLocale {
  if (typeof window === 'undefined') {
    return DEFAULT_LOCALE;
  }

  const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
  if (stored && SUPPORTED_LOCALES.includes(stored as AppLocale)) {
    return stored as AppLocale;
  }

  const browser = navigator.language.split('-')[0];
  if (SUPPORTED_LOCALES.includes(browser as AppLocale)) {
    return browser as AppLocale;
  }

  return DEFAULT_LOCALE;
}

const initialLocale = resolveInitialLocale();

void i18n
  .use(LocaleApiBackend)
  .use(initReactI18next)
  .init({
    lng: initialLocale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: [...SUPPORTED_LOCALES],
    keySeparator: '?.',
    defaultNS: 'common',
    ns: [...I18N_NAMESPACES],
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: true,
    },
  });

applyDocumentLocale(initialLocale);

export default i18n;
