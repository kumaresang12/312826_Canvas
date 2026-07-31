import { useEffect } from 'react';

import { updateCurrentUserPreferredLanguage } from '../api/users';

export const LOCALE_SELECTED_EVENT = 'canvas-locale-selected';

type LocaleSelectedDetail = {
  locale: string;
};

export function LocalePreferenceBridge() {
  useEffect(() => {
    const onLocaleSelected = (event: Event) => {
      const locale = (event as CustomEvent<LocaleSelectedDetail>).detail?.locale;
      if (!locale) return;
      void updateCurrentUserPreferredLanguage(locale).catch((error) => {
        console.warn('[i18n] Failed to save preferred language:', error);
      });
    };

    window.addEventListener(LOCALE_SELECTED_EVENT, onLocaleSelected);
    return () =>
      window.removeEventListener(LOCALE_SELECTED_EVENT, onLocaleSelected);
  }, []);

  return null;
}
