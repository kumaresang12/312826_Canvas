import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import ar from './locales/ar/ar';
import cs from './locales/cs/cs';
import de from './locales/de/de';
import en from './locales/en/en';
import es from './locales/es/es';
import fr from './locales/fr/fr';
import hu from './locales/hu/hu';
import it from './locales/it/it';
import ja from './locales/ja/ja';
import ko from './locales/ko/ko';
import pt from './locales/pt/pt';
import zh from './locales/zh/zh';
import { flatLocaleToResources } from './catalog';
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
    en: flatLocaleToResources(en),
    fr: flatLocaleToResources(fr),
    es: flatLocaleToResources(es),
    de: flatLocaleToResources(de),
    it: flatLocaleToResources(it),
    ar: flatLocaleToResources(ar),
    ja: flatLocaleToResources(ja),
    ko: flatLocaleToResources(ko),
    pt: flatLocaleToResources(pt),
    cs: flatLocaleToResources(cs),
    hu: flatLocaleToResources(hu),
    zh: flatLocaleToResources(zh),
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
