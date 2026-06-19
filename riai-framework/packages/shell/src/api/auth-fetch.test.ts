// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../auth/bff', () => ({
  redirectToSsoLogin: vi.fn(),
  sessionGet: vi.fn(() => null),
  sessionSet: vi.fn(),
  SSO_REDIRECT_GUARD_KEY: 'sso_redirect_in_progress',
}));

import { authFetch } from './auth-fetch';
import { redirectToSsoLogin, sessionGet } from '../auth/bff';

describe('authFetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('sets credentials: include on the request', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
    await authFetch('/api/data');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/data',
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('strips the Authorization header', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
    await authFetch('/api/data', { headers: { Authorization: 'Bearer token123' } });
    const sentHeaders: Headers = mockFetch.mock.calls[0][1].headers;
    expect(sentHeaders.get('Authorization')).toBeNull();
  });

  it('returns the response on a successful request', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
    const response = await authFetch('/api/data');
    expect(response.status).toBe(200);
  });

  it('redirects to SSO login on 401 for a regular endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await authFetch('/api/data');
    expect(redirectToSsoLogin).toHaveBeenCalled();
  });

  it('redirects to SSO login on 403 for a regular endpoint', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 403 })));
    await authFetch('/api/data');
    expect(redirectToSsoLogin).toHaveBeenCalled();
  });

  it('does NOT redirect on 401 for /v1/auth/me', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await authFetch('/v1/auth/me');
    expect(redirectToSsoLogin).not.toHaveBeenCalled();
  });

  it('does NOT redirect on 401 for /auth/me', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await authFetch('/auth/me');
    expect(redirectToSsoLogin).not.toHaveBeenCalled();
  });

  it('does NOT redirect when X-Skip-Sso-Redirect: 1 is set', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await authFetch('/api/data', { headers: { 'X-Skip-Sso-Redirect': '1' } });
    expect(redirectToSsoLogin).not.toHaveBeenCalled();
  });

  it('removes the X-Skip-Sso-Redirect header before forwarding', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
    await authFetch('/api/data', { headers: { 'X-Skip-Sso-Redirect': '1' } });
    const sentHeaders: Headers = mockFetch.mock.calls[0][1].headers;
    expect(sentHeaders.get('X-Skip-Sso-Redirect')).toBeNull();
  });

  it('does NOT redirect when a redirect is already in progress', async () => {
    vi.mocked(sessionGet).mockReturnValueOnce('1');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
    await authFetch('/api/data');
    expect(redirectToSsoLogin).not.toHaveBeenCalled();
  });
});
