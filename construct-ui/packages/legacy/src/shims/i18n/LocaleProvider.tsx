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
const INITIAL_LOCALE_FAILED_EVENT = 'canvas-initial-locale-failed';
const LOCALE_SELECTED_EVENT = 'canvas-locale-selected';

type ManifestLocale = {
  code: string;
  is_active: boolean;
  is_default: boolean;
  url: string | null;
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
      ({ code, is_active, url }) =>
        is_active &&
        Boolean(url) &&
        SUPPORTED_LOCALES.includes(code as AppLocale),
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
  const [localeReady, setLocaleReady] = useState(
    Boolean((globalThis as LocalisationGlobal).__CANVAS_INITIAL_LOCALE__),
  );
  const [localeLoadFailed, setLocaleLoadFailed] = useState(false);
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    const resolvedInitial = (globalThis as LocalisationGlobal)
      .__CANVAS_INITIAL_LOCALE__;
    if (resolvedInitial) return resolvedInitial;
    return initialManifest
      ? defaultLocale(initialManifest, initialLocales)
      : ((i18n.language.split('-')[0] as AppLocale) || DEFAULT_LOCALE);
  });

  const applyLocale = useCallback((nextLocale: AppLocale) => {
    if (!SUPPORTED_LOCALES.includes(nextLocale)) return;
    setLocaleState(nextLocale);
    localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    applyDocumentLocale(nextLocale);
  }, []);

  const setLocale = useCallback(
    (nextLocale: AppLocale) => {
      if (!supportedLocales.includes(nextLocale)) return;
      window.dispatchEvent(
        new CustomEvent(LOCALE_SELECTED_EVENT, {
          detail: { locale: nextLocale },
        }),
      );
    },
    [supportedLocales],
  );

  useEffect(() => {
    const applyManifest = (manifest: LocalisationManifest) => {
      const available = activeLocales(manifest);
      setSupportedLocales(available);
      const resolvedInitial = (globalThis as LocalisationGlobal)
        .__CANVAS_INITIAL_LOCALE__;
      if (resolvedInitial && available.includes(resolvedInitial)) {
        applyLocale(resolvedInitial);
      }
    };
    const onManifest = (event: Event) => {
      applyManifest((event as CustomEvent<LocalisationManifest>).detail);
    };
    const onInitialLocale = (event: Event) => {
      const resolved = (event as CustomEvent<{ locale: AppLocale }>).detail
        ?.locale;
      if (resolved) {
        applyLocale(resolved);
        setLocaleReady(true);
        setLocaleLoadFailed(false);
      }
    };
    const onInitialLocaleFailed = () => setLocaleLoadFailed(true);

    const loaded = (globalThis as LocalisationGlobal)
      .__CANVAS_LOCALISATION_MANIFEST__;
    if (loaded) applyManifest(loaded);
    window.addEventListener(LOCALISATION_MANIFEST_EVENT, onManifest);
    window.addEventListener(INITIAL_LOCALE_EVENT, onInitialLocale);
    window.addEventListener(
      INITIAL_LOCALE_FAILED_EVENT,
      onInitialLocaleFailed,
    );
    return () => {
      window.removeEventListener(LOCALISATION_MANIFEST_EVENT, onManifest);
      window.removeEventListener(INITIAL_LOCALE_EVENT, onInitialLocale);
      window.removeEventListener(
        INITIAL_LOCALE_FAILED_EVENT,
        onInitialLocaleFailed,
      );
    };
  }, [applyLocale]);

  const value = useMemo(
    () => ({ locale, setLocale, supportedLocales }),
    [locale, setLocale, supportedLocales],
  );

  return (
    <I18nextProvider i18n={i18n}>
      <LocaleContext.Provider value={value}>
        {localeReady ? children : localeLoadFailed ? (
          <div role="alert">Unable to load language resources.</div>
        ) : null}
      </LocaleContext.Provider>
    </I18nextProvider>
  );
};

export const useLocale = (): LocaleContextValue =>
  useContext(LocaleContext) ?? fallbackLocaleContext;
