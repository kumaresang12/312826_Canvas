import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/redirectToLoginDueToAuthFailure', () => ({
  redirectToLoginDueToAuthFailure: vi.fn(),
}));

import { LOCALE_STORAGE_KEY } from '../i18n/types';
import { authFetch } from './auth-fetch';

describe('authFetch locale headers', () => {
  afterEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses the current header-picker locale on every request', async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, 'zh');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await authFetch('/v1/example', {
      headers: { 'Accept-Language': 'en' },
    });

    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit;
    const headers = new Headers(requestInit.headers);
    expect(headers.get('Accept-Language')).toBe('zh');
    expect(headers.get('x-locale')).toBe('zh');
  });
});
