import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { I18nextProvider } from 'react-i18next';

import i18n from '@/i18n/config';
import { applyDocumentLocale } from '@/i18n/documentLocale';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  type AppLocale,
} from '@/i18n/types';

const LOCALISATION_MANIFEST_EVENT = 'canvas-localisation-manifest-loaded';
const INITIAL_LOCALE_EVENT = 'canvas-initial-locale-resolved';
const LOCALE_SELECTED_EVENT = 'canvas-locale-selected';

type ManifestLocale = {
  code: string;
  is_active: boolean;
  is_default: boolean;
};

type LocalisationManifest = {
  locales: ManifestLocale[];
};

type LocaleContextValue = {
  locale: AppLocale;
  setLocale: (locale: AppLocale) => void;
  supportedLocales: readonly AppLocale[];
};

type LocalisationGlobal = typeof globalThis & {
  __CANVAS_LOCALISATION_MANIFEST__?: LocalisationManifest;
  __CANVAS_INITIAL_LOCALE__?: AppLocale;
};

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

function activeLocales(manifest?: LocalisationManifest): AppLocale[] {
  if (!manifest) return [...SUPPORTED_LOCALES];
  return manifest.locales
    .filter(
      ({ code, is_active }) =>
        is_active && SUPPORTED_LOCALES.includes(code as AppLocale),
    )
    .map(({ code }) => code as AppLocale);
}

function defaultLocale(
  manifest: LocalisationManifest | undefined,
  available: readonly AppLocale[],
): AppLocale {
  const configuredDefault = manifest?.locales.find(
    ({ is_active, is_default }) => is_active && is_default,
  )?.code as AppLocale | undefined;
  return configuredDefault && available.includes(configuredDefault)
    ? configuredDefault
    : DEFAULT_LOCALE;
}

const fallbackLocaleContext: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  supportedLocales: SUPPORTED_LOCALES,
};

export const LocaleProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialManifest = (globalThis as LocalisationGlobal)
    .__CANVAS_LOCALISATION_MANIFEST__;
  const initialLocales = activeLocales(initialManifest);
  const [supportedLocales, setSupportedLocales] =
    useState<readonly AppLocale[]>(initialLocales);
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    const resolvedInitial = (globalThis as LocalisationGlobal)
      .__CANVAS_INITIAL_LOCALE__;
    if (resolvedInitial) return resolvedInitial;
    return initialManifest
      ? defaultLocale(initialManifest, initialLocales)
      : ((i18n.language.split('-')[0] as AppLocale) || DEFAULT_LOCALE);
  });

  const applyLocale = useCallback(
    (nextLocale: AppLocale, notifySelection: boolean) => {
      if (!SUPPORTED_LOCALES.includes(nextLocale)) return;
      void i18n.changeLanguage(nextLocale);
      setLocaleState(nextLocale);
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
      applyDocumentLocale(nextLocale);
      if (notifySelection) {
        window.dispatchEvent(
          new CustomEvent(LOCALE_SELECTED_EVENT, {
            detail: { locale: nextLocale },
          }),
        );
      }
    },
    [],
  );

  const setLocale = useCallback(
    (nextLocale: AppLocale) => applyLocale(nextLocale, true),
    [applyLocale],
  );

  useEffect(() => {
    const applyManifest = (manifest: LocalisationManifest) => {
      const available = activeLocales(manifest);
      setSupportedLocales(available);
      const resolvedInitial = (globalThis as LocalisationGlobal)
        .__CANVAS_INITIAL_LOCALE__;
      applyLocale(
        resolvedInitial && available.includes(resolvedInitial)
          ? resolvedInitial
          : defaultLocale(manifest, available),
        false,
      );
    };
    const onManifest = (event: Event) => {
      applyManifest((event as CustomEvent<LocalisationManifest>).detail);
    };
    const onInitialLocale = (event: Event) => {
      const resolved = (event as CustomEvent<{ locale: AppLocale }>).detail
        ?.locale;
      if (resolved) applyLocale(resolved, false);
    };

    const loaded = (globalThis as LocalisationGlobal)
      .__CANVAS_LOCALISATION_MANIFEST__;
    if (loaded) applyManifest(loaded);
    window.addEventListener(LOCALISATION_MANIFEST_EVENT, onManifest);
    window.addEventListener(INITIAL_LOCALE_EVENT, onInitialLocale);
    return () => {
      window.removeEventListener(LOCALISATION_MANIFEST_EVENT, onManifest);
      window.removeEventListener(INITIAL_LOCALE_EVENT, onInitialLocale);
    };
  }, [applyLocale]);

  const value = useMemo(
    () => ({ locale, setLocale, supportedLocales }),
    [locale, setLocale, supportedLocales],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
    </I18nextProvider>
  );
};

export const useLocale = (): LocaleContextValue =>
  useContext(LocaleContext) ?? fallbackLocaleContext;
