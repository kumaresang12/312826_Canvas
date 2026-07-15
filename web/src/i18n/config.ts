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
import navigationEs from './locales/es/navigation.json';
import agentCreationEs from './locales/es/agentCreation.json';
import collaborationEs from './locales/es/collaboration.json';
import commonEs from './locales/es/common.json';
import dashboardEs from './locales/es/dashboard.json';
import sidebarEs from './locales/es/sidebar.json';
import statusEs from './locales/es/status.json';
import emptyStateEs from './locales/es/emptyState.json';
import dialogsEs from './locales/es/dialogs.json';
import tooltipsEs from './locales/es/tooltips.json';
import canvasEs from './locales/es/canvas.json';
import chatEs from './locales/es/chat.json';
import journeyEs from './locales/es/journey.json';
import notificationsEs from './locales/es/notifications.json';
import helpEs from './locales/es/help.json';
import projectEs from './locales/es/project.json';
import pagesEs from './locales/es/pages.json';
import mcpEs from './locales/es/mcp.json';
import navigationDe from './locales/de/navigation.json';
import agentCreationDe from './locales/de/agentCreation.json';
import collaborationDe from './locales/de/collaboration.json';
import commonDe from './locales/de/common.json';
import dashboardDe from './locales/de/dashboard.json';
import sidebarDe from './locales/de/sidebar.json';
import statusDe from './locales/de/status.json';
import emptyStateDe from './locales/de/emptyState.json';
import dialogsDe from './locales/de/dialogs.json';
import tooltipsDe from './locales/de/tooltips.json';
import canvasDe from './locales/de/canvas.json';
import chatDe from './locales/de/chat.json';
import journeyDe from './locales/de/journey.json';
import notificationsDe from './locales/de/notifications.json';
import helpDe from './locales/de/help.json';
import projectDe from './locales/de/project.json';
import pagesDe from './locales/de/pages.json';
import mcpDe from './locales/de/mcp.json';
import navigationIt from './locales/it/navigation.json';
import agentCreationIt from './locales/it/agentCreation.json';
import collaborationIt from './locales/it/collaboration.json';
import commonIt from './locales/it/common.json';
import dashboardIt from './locales/it/dashboard.json';
import sidebarIt from './locales/it/sidebar.json';
import statusIt from './locales/it/status.json';
import emptyStateIt from './locales/it/emptyState.json';
import dialogsIt from './locales/it/dialogs.json';
import tooltipsIt from './locales/it/tooltips.json';
import canvasIt from './locales/it/canvas.json';
import chatIt from './locales/it/chat.json';
import journeyIt from './locales/it/journey.json';
import notificationsIt from './locales/it/notifications.json';
import helpIt from './locales/it/help.json';
import projectIt from './locales/it/project.json';
import pagesIt from './locales/it/pages.json';
import mcpIt from './locales/it/mcp.json';
import navigationAr from './locales/ar/navigation.json';
import agentCreationAr from './locales/ar/agentCreation.json';
import collaborationAr from './locales/ar/collaboration.json';
import commonAr from './locales/ar/common.json';
import dashboardAr from './locales/ar/dashboard.json';
import sidebarAr from './locales/ar/sidebar.json';
import statusAr from './locales/ar/status.json';
import emptyStateAr from './locales/ar/emptyState.json';
import dialogsAr from './locales/ar/dialogs.json';
import tooltipsAr from './locales/ar/tooltips.json';
import canvasAr from './locales/ar/canvas.json';
import chatAr from './locales/ar/chat.json';
import journeyAr from './locales/ar/journey.json';
import notificationsAr from './locales/ar/notifications.json';
import helpAr from './locales/ar/help.json';
import projectAr from './locales/ar/project.json';
import pagesAr from './locales/ar/pages.json';
import mcpAr from './locales/ar/mcp.json';
import navigationJa from './locales/ja/navigation.json';
import agentCreationJa from './locales/ja/agentCreation.json';
import collaborationJa from './locales/ja/collaboration.json';
import commonJa from './locales/ja/common.json';
import dashboardJa from './locales/ja/dashboard.json';
import sidebarJa from './locales/ja/sidebar.json';
import statusJa from './locales/ja/status.json';
import emptyStateJa from './locales/ja/emptyState.json';
import dialogsJa from './locales/ja/dialogs.json';
import tooltipsJa from './locales/ja/tooltips.json';
import canvasJa from './locales/ja/canvas.json';
import chatJa from './locales/ja/chat.json';
import journeyJa from './locales/ja/journey.json';
import notificationsJa from './locales/ja/notifications.json';
import helpJa from './locales/ja/help.json';
import projectJa from './locales/ja/project.json';
import pagesJa from './locales/ja/pages.json';
import mcpJa from './locales/ja/mcp.json';
import navigationKo from './locales/ko/navigation.json';
import agentCreationKo from './locales/ko/agentCreation.json';
import collaborationKo from './locales/ko/collaboration.json';
import commonKo from './locales/ko/common.json';
import dashboardKo from './locales/ko/dashboard.json';
import sidebarKo from './locales/ko/sidebar.json';
import statusKo from './locales/ko/status.json';
import emptyStateKo from './locales/ko/emptyState.json';
import dialogsKo from './locales/ko/dialogs.json';
import tooltipsKo from './locales/ko/tooltips.json';
import canvasKo from './locales/ko/canvas.json';
import chatKo from './locales/ko/chat.json';
import journeyKo from './locales/ko/journey.json';
import notificationsKo from './locales/ko/notifications.json';
import helpKo from './locales/ko/help.json';
import projectKo from './locales/ko/project.json';
import pagesKo from './locales/ko/pages.json';
import mcpKo from './locales/ko/mcp.json';
import navigationPt from './locales/pt/navigation.json';
import agentCreationPt from './locales/pt/agentCreation.json';
import collaborationPt from './locales/pt/collaboration.json';
import commonPt from './locales/pt/common.json';
import dashboardPt from './locales/pt/dashboard.json';
import sidebarPt from './locales/pt/sidebar.json';
import statusPt from './locales/pt/status.json';
import emptyStatePt from './locales/pt/emptyState.json';
import dialogsPt from './locales/pt/dialogs.json';
import tooltipsPt from './locales/pt/tooltips.json';
import canvasPt from './locales/pt/canvas.json';
import chatPt from './locales/pt/chat.json';
import journeyPt from './locales/pt/journey.json';
import notificationsPt from './locales/pt/notifications.json';
import helpPt from './locales/pt/help.json';
import projectPt from './locales/pt/project.json';
import pagesPt from './locales/pt/pages.json';
import mcpPt from './locales/pt/mcp.json';
import navigationCs from './locales/cs/navigation.json';
import agentCreationCs from './locales/cs/agentCreation.json';
import collaborationCs from './locales/cs/collaboration.json';
import commonCs from './locales/cs/common.json';
import dashboardCs from './locales/cs/dashboard.json';
import sidebarCs from './locales/cs/sidebar.json';
import statusCs from './locales/cs/status.json';
import emptyStateCs from './locales/cs/emptyState.json';
import dialogsCs from './locales/cs/dialogs.json';
import tooltipsCs from './locales/cs/tooltips.json';
import canvasCs from './locales/cs/canvas.json';
import chatCs from './locales/cs/chat.json';
import journeyCs from './locales/cs/journey.json';
import notificationsCs from './locales/cs/notifications.json';
import helpCs from './locales/cs/help.json';
import projectCs from './locales/cs/project.json';
import pagesCs from './locales/cs/pages.json';
import mcpCs from './locales/cs/mcp.json';
import navigationHu from './locales/hu/navigation.json';
import agentCreationHu from './locales/hu/agentCreation.json';
import collaborationHu from './locales/hu/collaboration.json';
import commonHu from './locales/hu/common.json';
import dashboardHu from './locales/hu/dashboard.json';
import sidebarHu from './locales/hu/sidebar.json';
import statusHu from './locales/hu/status.json';
import emptyStateHu from './locales/hu/emptyState.json';
import dialogsHu from './locales/hu/dialogs.json';
import tooltipsHu from './locales/hu/tooltips.json';
import canvasHu from './locales/hu/canvas.json';
import chatHu from './locales/hu/chat.json';
import journeyHu from './locales/hu/journey.json';
import notificationsHu from './locales/hu/notifications.json';
import helpHu from './locales/hu/help.json';
import projectHu from './locales/hu/project.json';
import pagesHu from './locales/hu/pages.json';
import mcpHu from './locales/hu/mcp.json';
import navigationZh from './locales/zh/navigation.json';
import agentCreationZh from './locales/zh/agentCreation.json';
import collaborationZh from './locales/zh/collaboration.json';
import commonZh from './locales/zh/common.json';
import dashboardZh from './locales/zh/dashboard.json';
import sidebarZh from './locales/zh/sidebar.json';
import statusZh from './locales/zh/status.json';
import emptyStateZh from './locales/zh/emptyState.json';
import dialogsZh from './locales/zh/dialogs.json';
import tooltipsZh from './locales/zh/tooltips.json';
import canvasZh from './locales/zh/canvas.json';
import chatZh from './locales/zh/chat.json';
import journeyZh from './locales/zh/journey.json';
import notificationsZh from './locales/zh/notifications.json';
import helpZh from './locales/zh/help.json';
import projectZh from './locales/zh/project.json';
import pagesZh from './locales/zh/pages.json';
import mcpZh from './locales/zh/mcp.json';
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
    es: {
      agentCreation: agentCreationEs,
      collaboration: collaborationEs,
      common: commonEs,
      dashboard: dashboardEs,
      navigation: navigationEs,
      sidebar: sidebarEs,
      status: statusEs,
      emptyState: emptyStateEs,
      dialogs: dialogsEs,
      tooltips: tooltipsEs,
      canvas: canvasEs,
      chat: chatEs,
      journey: journeyEs,
      notifications: notificationsEs,
      help: helpEs,
      project: projectEs,
      pages: pagesEs,
      mcp: mcpEs,
    },
    de: {
      agentCreation: agentCreationDe,
      collaboration: collaborationDe,
      common: commonDe,
      dashboard: dashboardDe,
      navigation: navigationDe,
      sidebar: sidebarDe,
      status: statusDe,
      emptyState: emptyStateDe,
      dialogs: dialogsDe,
      tooltips: tooltipsDe,
      canvas: canvasDe,
      chat: chatDe,
      journey: journeyDe,
      notifications: notificationsDe,
      help: helpDe,
      project: projectDe,
      pages: pagesDe,
      mcp: mcpDe,
    },
    it: {
      agentCreation: agentCreationIt,
      collaboration: collaborationIt,
      common: commonIt,
      dashboard: dashboardIt,
      navigation: navigationIt,
      sidebar: sidebarIt,
      status: statusIt,
      emptyState: emptyStateIt,
      dialogs: dialogsIt,
      tooltips: tooltipsIt,
      canvas: canvasIt,
      chat: chatIt,
      journey: journeyIt,
      notifications: notificationsIt,
      help: helpIt,
      project: projectIt,
      pages: pagesIt,
      mcp: mcpIt,
    },
    ar: {
      agentCreation: agentCreationAr,
      collaboration: collaborationAr,
      common: commonAr,
      dashboard: dashboardAr,
      navigation: navigationAr,
      sidebar: sidebarAr,
      status: statusAr,
      emptyState: emptyStateAr,
      dialogs: dialogsAr,
      tooltips: tooltipsAr,
      canvas: canvasAr,
      chat: chatAr,
      journey: journeyAr,
      notifications: notificationsAr,
      help: helpAr,
      project: projectAr,
      pages: pagesAr,
      mcp: mcpAr,
    },
    ja: {
      agentCreation: agentCreationJa,
      collaboration: collaborationJa,
      common: commonJa,
      dashboard: dashboardJa,
      navigation: navigationJa,
      sidebar: sidebarJa,
      status: statusJa,
      emptyState: emptyStateJa,
      dialogs: dialogsJa,
      tooltips: tooltipsJa,
      canvas: canvasJa,
      chat: chatJa,
      journey: journeyJa,
      notifications: notificationsJa,
      help: helpJa,
      project: projectJa,
      pages: pagesJa,
      mcp: mcpJa,
    },
    ko: {
      agentCreation: agentCreationKo,
      collaboration: collaborationKo,
      common: commonKo,
      dashboard: dashboardKo,
      navigation: navigationKo,
      sidebar: sidebarKo,
      status: statusKo,
      emptyState: emptyStateKo,
      dialogs: dialogsKo,
      tooltips: tooltipsKo,
      canvas: canvasKo,
      chat: chatKo,
      journey: journeyKo,
      notifications: notificationsKo,
      help: helpKo,
      project: projectKo,
      pages: pagesKo,
      mcp: mcpKo,
    },
    pt: {
      agentCreation: agentCreationPt,
      collaboration: collaborationPt,
      common: commonPt,
      dashboard: dashboardPt,
      navigation: navigationPt,
      sidebar: sidebarPt,
      status: statusPt,
      emptyState: emptyStatePt,
      dialogs: dialogsPt,
      tooltips: tooltipsPt,
      canvas: canvasPt,
      chat: chatPt,
      journey: journeyPt,
      notifications: notificationsPt,
      help: helpPt,
      project: projectPt,
      pages: pagesPt,
      mcp: mcpPt,
    },
    cs: {
      agentCreation: agentCreationCs,
      collaboration: collaborationCs,
      common: commonCs,
      dashboard: dashboardCs,
      navigation: navigationCs,
      sidebar: sidebarCs,
      status: statusCs,
      emptyState: emptyStateCs,
      dialogs: dialogsCs,
      tooltips: tooltipsCs,
      canvas: canvasCs,
      chat: chatCs,
      journey: journeyCs,
      notifications: notificationsCs,
      help: helpCs,
      project: projectCs,
      pages: pagesCs,
      mcp: mcpCs,
    },
    hu: {
      agentCreation: agentCreationHu,
      collaboration: collaborationHu,
      common: commonHu,
      dashboard: dashboardHu,
      navigation: navigationHu,
      sidebar: sidebarHu,
      status: statusHu,
      emptyState: emptyStateHu,
      dialogs: dialogsHu,
      tooltips: tooltipsHu,
      canvas: canvasHu,
      chat: chatHu,
      journey: journeyHu,
      notifications: notificationsHu,
      help: helpHu,
      project: projectHu,
      pages: pagesHu,
      mcp: mcpHu,
    },
    zh: {
      agentCreation: agentCreationZh,
      collaboration: collaborationZh,
      common: commonZh,
      dashboard: dashboardZh,
      navigation: navigationZh,
      sidebar: sidebarZh,
      status: statusZh,
      emptyState: emptyStateZh,
      dialogs: dialogsZh,
      tooltips: tooltipsZh,
      canvas: canvasZh,
      chat: chatZh,
      journey: journeyZh,
      notifications: notificationsZh,
      help: helpZh,
      project: projectZh,
      pages: pagesZh,
      mcp: mcpZh,
    },
  },
  lng: initialLocale,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: [...SUPPORTED_LOCALES],
  keySeparator: '?.',
  defaultNS: 'common',
  ns: ['common', 'dashboard', 'navigation', 'sidebar', 'status', 'emptyState', 'agentCreation', 'collaboration', 'dialogs', 'tooltips', 'canvas', 'chat', 'journey', 'notifications', 'help', 'project', 'pages', 'mcp'],
  interpolation: {
    escapeValue: false,
  },
});

applyDocumentLocale(initialLocale);

export default i18n;
