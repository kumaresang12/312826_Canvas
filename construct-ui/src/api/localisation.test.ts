import { beforeEach, describe, expect, it, vi } from 'vitest';

const i18nMock = vi.hoisted(() => ({
  language: 'fr',
  addResourceBundle: vi.fn(),
  changeLanguage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/i18n/config', () => ({ default: i18nMock }));

import {
  activateLocalisationLocale,
  applyInitialLocalePreference,
  syncLocalisationResources,
} from './localisation';

const manifest = {
  current_version: 'v20260730182537',
  published_at: '2026-07-30T18:25:37.961884Z',
  published_by: 'publisher@example.com',
  default_locale: 'en',
  locales: [
    {
      code: 'en',
      label: 'English',
      is_active: true,
      is_default: true,
      url: 'https://minio.example/localisation/en.json',
    },
    {
      code: 'fr',
      label: 'French',
      is_active: true,
      is_default: false,
      url: 'https://minio.example/localisation/fr.json',
    },
    {
      code: 'pt',
      label: 'Portuguese',
      is_active: true,
      is_default: false,
      url: null,
    },
  ],
};

describe('syncLocalisationResources', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    i18nMock.addResourceBundle.mockReset();
    i18nMock.changeLanguage.mockReset().mockResolvedValue(undefined);
    delete (
      globalThis as typeof globalThis & {
        __CANVAS_LOCALISATION_MANIFEST__?: unknown;
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__;
    delete (
      globalThis as typeof globalThis & {
        __CANVAS_LOCALISATION_MANIFEST__?: unknown;
      }
    ).__CANVAS_LOCALISATION_MANIFEST__;
  });

  it('prefers the user language over the manifest default', () => {
    const selected = applyInitialLocalePreference('fr', {
      ...manifest,
      locales: manifest.locales.map((locale) => ({
        ...locale,
        is_default: locale.code === 'pt',
        url:
          locale.code === 'pt'
            ? 'https://minio.example/localisation/pt.json'
            : locale.url,
      })),
    });

    expect(selected).toBe('fr');
  });

  it('uses the manifest default when the user language is null', () => {
    const selected = applyInitialLocalePreference(null, {
      ...manifest,
      locales: manifest.locales.map((locale) => ({
        ...locale,
        is_default: locale.code === 'pt',
        url:
          locale.code === 'pt'
            ? 'https://minio.example/localisation/pt.json'
            : locale.url,
      })),
    });

    expect(selected).toBe('pt');
  });

  it('falls back to the manifest default when the preference has no URL', () => {
    expect(applyInitialLocalePreference('pt', manifest)).toBe('en');
  });

  it('loads only the manifest before a locale is selected', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(manifest), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(syncLocalisationResources()).resolves.toEqual(manifest);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/riai/cp-superadmin-backend/v1/localisation/manifest',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(i18nMock.addResourceBundle).toHaveBeenCalledWith(
      'en',
      'common',
      {
        language: {
          en: 'English',
          fr: 'French',
        },
      },
      true,
      true,
    );
    expect(i18nMock.changeLanguage).not.toHaveBeenCalled();
  });

  it('fetches and activates the selected locale URL dynamically', async () => {
    const frenchManifest = {
      ...manifest,
      current_version: 'v-dynamic-fr',
      default_locale: 'fr',
      locales: manifest.locales.map((locale) => ({
        ...locale,
        is_default: locale.code === 'fr',
      })),
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          'construct.common.language.label': 'Langue',
          'construct.common.welcome': 'Bienvenue',
          'construct-ui.common.legacyWelcome': 'Bienvenue aussi',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      activateLocalisationLocale('fr', frenchManifest),
    ).resolves.toBe('fr');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://minio.example/localisation/fr.json',
      expect.objectContaining({ credentials: 'omit' }),
    );
    expect(i18nMock.addResourceBundle).toHaveBeenCalledWith(
      'fr',
      'common',
      {
        language: { label: 'Langue' },
        welcome: 'Bienvenue',
        legacyWelcome: 'Bienvenue aussi',
      },
      true,
      true,
    );
    expect(i18nMock.changeLanguage).toHaveBeenCalledWith('fr');
  });

  it('rejects an invalid manifest response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ locales: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(syncLocalisationResources()).rejects.toThrow(
      'Localisation manifest response is invalid',
    );
  });
});
