import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCpApiBaseUrl, getWorkspacesMyUrl } from './getCpApiBaseUrl';

describe('getCpApiBaseUrl', () => {
  afterEach(() => {
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.unstubAllEnvs();
  });

  it('reads VITE_CP_API_BASE_URL from __RIAI_CONFIG__ and strips trailing slash', () => {
    (globalThis as { __RIAI_CONFIG__: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_CP_API_BASE_URL: 'https://dev01.example.com/riai/cp-superadmin-backend/',
    };

    expect(getCpApiBaseUrl()).toBe(
      'https://dev01.example.com/riai/cp-superadmin-backend',
    );
  });

  it('builds /v1/workspaces/my from the CP base', () => {
    (globalThis as { __RIAI_CONFIG__: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_CP_API_BASE_URL: 'https://dev01.example.com/riai/cp-superadmin-backend',
    };

    expect(getWorkspacesMyUrl()).toBe(
      'https://dev01.example.com/riai/cp-superadmin-backend/v1/workspaces/my',
    );
  });

  it('returns null when CP API base is unset', () => {
    vi.stubEnv('VITE_CP_API_BASE_URL', '');
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    expect(getWorkspacesMyUrl()).toBeNull();
  });
});
