import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import navigationEn from './locales/en/navigation.json';
import agentCreationEn from './locales/en/agentCreation.json';
import collaborationEn from './locales/en/collaboration.json';
import commonEn from './locales/en/common.json';
import dashboardEn from './locales/en/dashboard.json';
import sidebarEn from './locales/en/sidebar.json';
import statusEn from './locales/en/status.json';
import emptyStateEn from './locales/en/emptyState.json';
import dialogsEn from './locales/en/dialogs.json';
import tooltipsEn from './locales/en/tooltips.json';
import canvasEn from './locales/en/canvas.json';
import chatEn from './locales/en/chat.json';
import journeyEn from './locales/en/journey.json';
import notificationsEn from './locales/en/notifications.json';
import helpEn from './locales/en/help.json';
import projectEn from './locales/en/project.json';
import pagesEn from './locales/en/pages.json';
import mcpEn from './locales/en/mcp.json';
import navigationFr from './locales/fr/navigation.json';
import agentCreationFr from './locales/fr/agentCreation.json';
import collaborationFr from './locales/fr/collaboration.json';
import commonFr from './locales/fr/common.json';
import dashboardFr from './locales/fr/dashboard.json';
import sidebarFr from './locales/fr/sidebar.json';
import statusFr from './locales/fr/status.json';
import emptyStateFr from './locales/fr/emptyState.json';
import dialogsFr from './locales/fr/dialogs.json';
import tooltipsFr from './locales/fr/tooltips.json';
import canvasFr from './locales/fr/canvas.json';
import chatFr from './locales/fr/chat.json';
import journeyFr from './locales/fr/journey.json';
import notificationsFr from './locales/fr/notifications.json';
import helpFr from './locales/fr/help.json';
import projectFr from './locales/fr/project.json';
import pagesFr from './locales/fr/pages.json';
import mcpFr from './locales/fr/mcp.json';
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
      emptyState: emptyStateEn,
      dialogs: dialogsEn,
      tooltips: tooltipsEn,
      canvas: canvasEn,
      chat: chatEn,
      journey: journeyEn,
      notifications: notificationsEn,
      help: helpEn,
      project: projectEn,
      pages: pagesEn,
      mcp: mcpEn,
    },
    fr: {
      agentCreation: agentCreationFr,
      collaboration: collaborationFr,
      common: commonFr,
      dashboard: dashboardFr,
      navigation: navigationFr,
      sidebar: sidebarFr,
      status: statusFr,
      emptyState: emptyStateFr,
      dialogs: dialogsFr,
      tooltips: tooltipsFr,
      canvas: canvasFr,
      chat: chatFr,
      journey: journeyFr,
      notifications: notificationsFr,
      help: helpFr,
      project: projectFr,
      pages: pagesFr,
      mcp: mcpFr,
    },
  },
  lng: initialLocale,
  fallbackLng: DEFAULT_LOCALE,
  defaultNS: 'common',
  ns: ['common', 'dashboard', 'navigation', 'sidebar', 'status', 'emptyState', 'agentCreation', 'collaboration', 'dialogs', 'tooltips', 'canvas', 'chat', 'journey', 'notifications', 'help', 'project', 'pages', 'mcp'],
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLocale;
}

export default i18n;
