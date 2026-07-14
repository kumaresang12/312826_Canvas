import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { I18nextProvider } from 'react-i18next';

import i18n from '../i18n/config';
import { applyDocumentLocale } from '../i18n/documentLocale';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '../i18n/types';

export type LocaleContextValue = {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  supportedLocales: readonly AppLocale[];
};

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

const fallbackLocaleContext: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  supportedLocales: SUPPORTED_LOCALES,
};

interface LocaleProviderProps {
  children: React.ReactNode;
}

export const LocaleProvider: React.FC<LocaleProviderProps> = ({ children }) => {
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    const current = i18n.language.split('-')[0] as AppLocale;
    return SUPPORTED_LOCALES.includes(current) ? current : DEFAULT_LOCALE;
  });

  const setLocale = useCallback((nextLocale: AppLocale) => {
    if (!SUPPORTED_LOCALES.includes(nextLocale)) {
      return;
    }

    void i18n.changeLanguage(nextLocale);
    setLocaleState(nextLocale);

    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    }
    applyDocumentLocale(nextLocale);
  }, []);

  const contextValue = useMemo<LocaleContextValue>(
    () => ({
      locale,
      setLocale,
      supportedLocales: SUPPORTED_LOCALES,
    }),
    [locale, setLocale],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <LocaleContext.Provider value={contextValue}>{children}</LocaleContext.Provider>
    </I18nextProvider>
  );
};

export const useLocale = (): LocaleContextValue => {
  const context = useContext(LocaleContext);
  return context ?? fallbackLocaleContext;
};
