import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { canvasUiEn } from '@riai/canvas-ui';
import { canvasShellEn } from '@riai/canvas-shell';
import { canvasUiFr } from './locales/fr/canvas-ui';
import { canvasShellFr } from './locales/fr/canvas-shell';

// Pre-load both languages so changeLanguage() switches instantly with no async fetch.
const i18n = createInstance();

void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  resources: {
    en: {
      'canvas-ui': canvasUiEn,
      'canvas-shell': canvasShellEn,
    },
    fr: {
      'canvas-ui': canvasUiFr,
      'canvas-shell': canvasShellFr,
    },
  },
});

export { i18n };
