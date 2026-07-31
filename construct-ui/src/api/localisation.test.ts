import { beforeEach, describe, expect, it, vi } from 'vitest';

const i18nMock = vi.hoisted(() => ({
  language: 'fr',
  addResourceBundle: vi.fn(),
  changeLanguage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/i18n/config', () => ({ default: i18nMock }));

import {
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
        __CANVAS_INITIAL_LOCALE__?: unknown;
      }
    ).__CANVAS_INITIAL_LOCALE__;
  });

  it('prefers the user language over the manifest default', () => {
    const selected = applyInitialLocalePreference('fr', {
      ...manifest,
      locales: manifest.locales.map((locale) => ({
        ...locale,
        is_default: locale.code === 'pt',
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
      })),
    });

    expect(selected).toBe('pt');
  });

  it('loads the manifest and installs available remote locale catalogs', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(manifest), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            module: 'construct',
            module_name: 'Construct',
            description: 'Construct translations',
            keys: [
              {
                key: 'construct.common.language.label',
                feature: 'language',
                feature_name: 'Language',
                description: 'Language label',
                value: 'Langue',
              },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(syncLocalisationResources()).resolves.toEqual(manifest);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/riai/cp-superadmin-backend/v1/localisation/manifest',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://minio.example/localisation/fr.json',
      expect.objectContaining({ credentials: 'omit' }),
    );
    expect(i18nMock.addResourceBundle).toHaveBeenCalledWith(
      'fr',
      'common',
      { language: { label: 'Langue' } },
      true,
      true,
    );
    expect(i18nMock.addResourceBundle).toHaveBeenCalledWith(
      'fr',
      'common',
      { language: { fr: 'French', pt: 'Portuguese' } },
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
