import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import navigationEn from './locales/en/navigation.json';
import agentCreationEn from './locales/en/agentCreation.json';
import collaborationEn from './locales/en/collaboration.json';
import commonEn from './locales/en/common.json';
import dashboardEn from './locales/en/dashboard.json';
import sidebarEn from './locales/en/sidebar.json';
import statusEn from './locales/en/status.json';
import navigationFr from './locales/fr/navigation.json';
import agentCreationFr from './locales/fr/agentCreation.json';
import collaborationFr from './locales/fr/collaboration.json';
import commonFr from './locales/fr/common.json';
import dashboardFr from './locales/fr/dashboard.json';
import sidebarFr from './locales/fr/sidebar.json';
import statusFr from './locales/fr/status.json';
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, type AppLocale, SUPPORTED_LOCALES } from './types';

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
    en: {
      agentCreation: agentCreationEn,
      collaboration: collaborationEn,
      common: commonEn,
      dashboard: dashboardEn,
      navigation: navigationEn,
      sidebar: sidebarEn,
      status: statusEn,
    },
    fr: {
      agentCreation: agentCreationFr,
      collaboration: collaborationFr,
      common: commonFr,
      dashboard: dashboardFr,
      navigation: navigationFr,
      sidebar: sidebarFr,
      status: statusFr,
    },
  },
  lng: initialLocale,
  fallbackLng: DEFAULT_LOCALE,
  defaultNS: 'common',
  ns: ['common', 'dashboard', 'navigation', 'sidebar', 'status', 'agentCreation', 'collaboration'],
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLocale;
}

export default i18n;
