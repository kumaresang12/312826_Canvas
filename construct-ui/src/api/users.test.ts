import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getCurrentAuthenticatedUser,
  updateCurrentUserPreferredLanguage,
} from './users';

describe('updateCurrentUserPreferredLanguage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the preferred language from the auth me response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({
          authenticated: true,
          user: { preferred_language: 'en' },
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    await expect(getCurrentAuthenticatedUser()).resolves.toMatchObject({
      preferred_language: 'en',
    });
  });

  it('persists the selected locale through the BFF cookie session', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await updateCurrentUserPreferredLanguage('fr');

    expect(fetchMock).toHaveBeenCalledWith(
      '/v1/users/me',
      expect.objectContaining({
        method: 'PUT',
        credentials: 'include',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'Accept-Language': 'fr',
        }),
        body: JSON.stringify({ preferred_language: 'fr' }),
      }),
    );
  });

  it('rejects when the preference update fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 400 })),
    );

    await expect(updateCurrentUserPreferredLanguage('xx')).rejects.toThrow(
      'PUT /v1/users/me failed: 400',
    );
  });
});
