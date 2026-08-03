import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const i18nMock = vi.hoisted(() => ({
  language: 'fr',
  changeLanguage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/i18n/config', () => ({ default: i18nMock }));
vi.mock('@/i18n/documentLocale', () => ({
  applyDocumentLocale: vi.fn(),
}));

import { LocaleProvider, useLocale } from './LocaleProvider';

function Consumer() {
  const { locale, setLocale, supportedLocales } = useLocale();
  return (
    <>
      <span data-testid="selected">{locale}</span>
      <span data-testid="options">{supportedLocales.join(',')}</span>
      <button type="button" onClick={() => setLocale('fr')}>
        Select French
      </button>
    </>
  );
}

describe('dynamic LocaleProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    delete (
      globalThis as typeof globalThis & {
        __CANVAS_LOCALISATION_MANIFEST__?: unknown;
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_LOCALISATION_MANIFEST__;
    delete (
      globalThis as typeof globalThis & {
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__;
    i18nMock.changeLanguage.mockClear();
  });

  it('shows active manifest locales and selects its default locale', () => {
    (
      globalThis as typeof globalThis & {
        __CANVAS_LOCALISATION_MANIFEST__?: unknown;
      }
    ).__CANVAS_LOCALISATION_MANIFEST__ = {
      locales: [
        { code: 'en', is_active: true, is_default: false, url: '/en.json' },
        { code: 'de', is_active: true, is_default: true, url: '/de.json' },
        { code: 'fr', is_active: false, is_default: false, url: '/fr.json' },
      ],
    };
    (
      globalThis as typeof globalThis & {
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__ = 'de';

    render(
      <LocaleProvider>
        <Consumer />
      </LocaleProvider>,
    );

    expect(screen.getByTestId('options')).toHaveTextContent('en,de');
    expect(screen.getByTestId('selected')).toHaveTextContent('de');
  });

  it('updates options when a manifest event arrives after mounting', () => {
    (
      globalThis as typeof globalThis & {
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__ = 'fr';
    render(
      <LocaleProvider>
        <Consumer />
      </LocaleProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent('canvas-localisation-manifest-loaded', {
          detail: {
            locales: [
              { code: 'en', is_active: true, is_default: true, url: '/en.json' },
              { code: 'ja', is_active: true, is_default: false, url: '/ja.json' },
              { code: 'pt', is_active: true, is_default: false, url: null },
              { code: 'it', is_active: false, is_default: false, url: '/it.json' },
            ],
          },
        }),
      );
    });

    expect(screen.getByTestId('options')).toHaveTextContent('en,ja');
    // The current locale changes only after its remote resource has loaded.
    expect(screen.getByTestId('selected')).toHaveTextContent('fr');
  });

  it('emits an event only when the user selects a locale', () => {
    (
      globalThis as typeof globalThis & {
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__ = 'fr';
    const listener = vi.fn();
    window.addEventListener('canvas-locale-selected', listener);
    render(
      <LocaleProvider>
        <Consumer />
      </LocaleProvider>,
    );

    screen.getByRole('button', { name: 'Select French' }).click();

    expect(listener).toHaveBeenCalledOnce();
    expect((listener.mock.calls[0]?.[0] as CustomEvent).detail).toEqual({
      locale: 'fr',
    });
    window.removeEventListener('canvas-locale-selected', listener);
  });

  it('applies the preferred language resolved after user and manifest calls', () => {
    render(
      <LocaleProvider>
        <Consumer />
      </LocaleProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent('canvas-initial-locale-resolved', {
          detail: { locale: 'en' },
        }),
      );
    });

    expect(screen.getByTestId('selected')).toHaveTextContent('en');
  });
});
