// @vitest-environment jsdom
/**
 * Auth Adapter Tests
 *
 * Validates the two concrete auth adapters satisfy the AuthAdapter contract
 * and behave correctly in their respective modes.
 *
 * BffCookieAdapter: production — cookie session, getToken() always null
 * OfflineDevelopmentAdapter: local dev — immediate auth, stub token
 *
 * These tests give new team members a clear spec for how auth works
 * and protect against regressions as the BFF evolves.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─────────────────────────────────────────────────────────────────────────────
// OfflineDevelopmentAdapter
// ─────────────────────────────────────────────────────────────────────────────

describe('OfflineDevelopmentAdapter', () => {
  async function getAdapter() {
    const { OfflineDevelopmentAdapter } = await import(
      './OfflineDevelopmentAdapter'
    );
    return new OfflineDevelopmentAdapter();
  }

  it('is not authenticated before initialize()', async () => {
    const adapter = await getAdapter();
    expect(await adapter.isLoggedIn()).toBe(false);
  });

  it('is authenticated after initialize()', async () => {
    const adapter = await getAdapter();
    await adapter.initialize();
    expect(await adapter.isLoggedIn()).toBe(true);
  });

  it('getUser() returns a valid dev user after initialize()', async () => {
    const adapter = await getAdapter();
    await adapter.initialize();
    const user = adapter.getUser();
    expect(user).toBeDefined();
    expect(user.email).toBe('dev@riai.local');
    expect(Array.isArray(user.groups)).toBe(true);
  });

  it('getToken() returns a non-null string (dev mode has a stub token)', async () => {
    const adapter = await getAdapter();
    await adapter.initialize();
    const token = await adapter.getToken();
    expect(token).toBeTruthy();
    expect(typeof token).toBe('string');
  });

  it('logout() clears authentication', async () => {
    const adapter = await getAdapter();
    await adapter.initialize();
    await adapter.logout();
    expect(await adapter.isLoggedIn()).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// BffCookieAdapter
// ─────────────────────────────────────────────────────────────────────────────

describe('BffCookieAdapter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  async function getAdapter() {
    const { BffCookieAdapter } = await import(
      './BffCookieAdapter'
    );
    return new BffCookieAdapter();
  }

  it('getToken() ALWAYS returns null (BFF injects Bearer server-side)', async () => {
    const adapter = await getAdapter();
    // This is the critical security contract — browser code must never hold a downstream token
    const token = await adapter.getToken();
    expect(token).toBeNull();
  });

  it('is authenticated when /v1/auth/me returns 200', async () => {
    const adapter = await getAdapter();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ email: 'alice@riai.com', name: 'Alice', groups: ['riai-users'] }),
    }));

    await adapter.initialize();
    expect(await adapter.isLoggedIn()).toBe(true);
    const user = adapter.getUser();
    expect(user?.email).toBe('alice@riai.com');
    expect(user?.groups).toContain('riai-users');
  });

  it('is NOT authenticated when /v1/auth/me returns 401', async () => {
    const adapter = await getAdapter();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));

    await adapter.initialize();
    expect(await adapter.isLoggedIn()).toBe(false);
    expect(adapter.getUser()).toBeNull();
  });

  it('handles network failure gracefully (not authenticated, no throw)', async () => {
    const adapter = await getAdapter();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    await expect(adapter.initialize()).resolves.not.toThrow();
    expect(await adapter.isLoggedIn()).toBe(false);
  });

  it('logout() is a BFF redirect, not a fetch', async () => {
    // Contract change (real BFF flow): logout navigates the browser to the BFF
    // /logout endpoint (handled server-side), rather than POSTing /v1/auth/logout.
    const adapter = await getAdapter();
    const mockFetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal('fetch', mockFetch);

    await adapter.initialize();
    mockFetch.mockClear();
    await adapter.logout();

    expect(mockFetch).not.toHaveBeenCalled();
    expect(await adapter.isLoggedIn()).toBe(false);
  });

  it('login() strips the base path from return_to to avoid double-path redirect', async () => {
    const adapter = await getAdapter();
    const navigated: string[] = [];
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    const mockLocation = {
      pathname: '/riai/canvas-web/home/projects',
      search: '',
      hash: '',
      href: 'https://host/riai/canvas-web/home/projects',
      origin: 'https://host',
      assign: (url: string) => navigated.push(url),
    };
    vi.stubGlobal('location', mockLocation);
    vi.stubGlobal('window', { location: mockLocation });
    vi.stubEnv('BASE_URL', '/riai/canvas-web/');

    adapter.login();

    expect(navigated.length).toBe(1);
    const url = new URL(navigated[0], 'https://host');
    const returnTo = decodeURIComponent(url.searchParams.get('return_to') ?? '');
    // Must be the app-relative path, NOT the full /riai/canvas-web/home/projects
    expect(returnTo).toBe('/home/projects');
    expect(returnTo).not.toContain('/riai/canvas-web');
  });

  it('clears authentication state after logout()', async () => {
    const adapter = await getAdapter();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ email: 'alice@riai.com', groups: [] }),
    }));

    await adapter.initialize();
    expect(await adapter.isLoggedIn()).toBe(true);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    await adapter.logout();
    expect(await adapter.isLoggedIn()).toBe(false);
    expect(adapter.getUser()).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// AuthAdapter interface conformance (applies to both adapters)
// ─────────────────────────────────────────────────────────────────────────────

describe('AuthAdapter interface conformance', () => {
  const adapterFactories = [
    {
      name: 'OfflineDevelopmentAdapter',
      factory: async () => {
        const { OfflineDevelopmentAdapter } = await import('./OfflineDevelopmentAdapter');
        return new OfflineDevelopmentAdapter();
      },
    },
    {
      name: 'BffCookieAdapter',
      factory: async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
        const { BffCookieAdapter } = await import('./BffCookieAdapter');
        return new BffCookieAdapter();
      },
    },
  ];

  for (const { name, factory } of adapterFactories) {
    describe(name, () => {
      it('implements initialize()', async () => {
        const adapter = await factory();
        expect(typeof adapter.initialize).toBe('function');
        await expect(adapter.initialize()).resolves.not.toThrow();
      });

      it('implements isLoggedIn()', async () => {
        const adapter = await factory();
        expect(typeof adapter.isLoggedIn).toBe('function');
        const result = await adapter.isLoggedIn();
        expect(typeof result).toBe('boolean');
      });

      it('implements getToken()', async () => {
        const adapter = await factory();
        expect(typeof adapter.getToken).toBe('function');
        const token = await adapter.getToken();
        expect(token === null || typeof token === 'string').toBe(true);
      });

      it('implements logout()', async () => {
        const adapter = await factory();
        expect(typeof adapter.logout).toBe('function');
        await expect(adapter.logout()).resolves.not.toThrow();
      });
    });
  }
});
