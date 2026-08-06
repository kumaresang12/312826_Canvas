export const LOCALE_SELECTED_EVENT = 'canvas-locale-selected';

export function requestLocaleChange(locale: string): void {
  window.dispatchEvent(
    new CustomEvent(LOCALE_SELECTED_EVENT, {
      detail: { locale },
    }),
  );
}

export function subscribeToLocaleChanges(
  listener: (locale: string) => void,
): () => void {
  const handler = (event: Event) => {
    const locale = (event as CustomEvent<{ locale?: unknown }>).detail?.locale;
    if (typeof locale === 'string' && locale.trim()) {
      listener(locale);
    }
  };

  window.addEventListener(LOCALE_SELECTED_EVENT, handler);
  return () => window.removeEventListener(LOCALE_SELECTED_EVENT, handler);
}
