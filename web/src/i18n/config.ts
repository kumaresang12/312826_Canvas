import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import ar from './locales/ar/ar.json';
import cs from './locales/cs/cs.json';
import de from './locales/de/de.json';
import en from './locales/en/en.json';
import es from './locales/es/es.json';
import fr from './locales/fr/fr.json';
import hu from './locales/hu/hu.json';
import it from './locales/it/it.json';
import ja from './locales/ja/ja.json';
import ko from './locales/ko/ko.json';
import pt from './locales/pt/pt.json';
import zh from './locales/zh/zh.json';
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

void i18n.use(initReactI18next).init({
  resources: {
    en,
    fr,
    es,
    de,
    it,
    ar,
    ja,
    ko,
    pt,
    cs,
    hu,
    zh,
  },
  lng: initialLocale,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: [...SUPPORTED_LOCALES],
  keySeparator: '?.',
  defaultNS: 'common',
  ns: [...I18N_NAMESPACES],
  interpolation: {
    escapeValue: false,
  },
});

applyDocumentLocale(initialLocale);

export default i18n;
