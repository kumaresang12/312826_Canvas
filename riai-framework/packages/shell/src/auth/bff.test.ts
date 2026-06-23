// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  sessionGet,
  sessionSet,
  sessionRemove,
  buildApiUrl,
  buildLoginUrl,
  buildLogoutUrl,
  getApiBaseUrl,
  SSO_REDIRECT_GUARD_KEY,
  LOGOUT_IN_PROGRESS_KEY,
} from './bff';

describe('session storage helpers', () => {
  beforeEach(() => sessionStorage.clear());

  it('sessionSet and sessionGet round-trip a value', () => {
    sessionSet('my-key', 'my-value');
    expect(sessionGet('my-key')).toBe('my-value');
  });

  it('sessionGet returns null for a missing key', () => {
    expect(sessionGet('does-not-exist')).toBeNull();
  });

  it('sessionRemove deletes the key', () => {
    sessionSet('my-key', 'my-value');
    sessionRemove('my-key');
    expect(sessionGet('my-key')).toBeNull();
  });

  it('sessionRemove is a no-op for a key that does not exist', () => {
    expect(() => sessionRemove('phantom-key')).not.toThrow();
  });
});

describe('URL builders', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__;
  });

  it('getApiBaseUrl returns empty string when VITE_CANVAS_API_URL is not set', () => {
    expect(getApiBaseUrl()).toBe('');
  });

  it('getApiBaseUrl strips a trailing slash', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://api.example.com/',
    };
    expect(getApiBaseUrl()).toBe('https://api.example.com');
  });

  it('buildApiUrl adds the path to the base URL', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://api.example.com',
    };
    expect(buildApiUrl('/v1/auth/me')).toBe('https://api.example.com/v1/auth/me');
  });

  it('buildApiUrl adds a leading slash when the path is missing it', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://api.example.com',
    };
    expect(buildApiUrl('v1/auth/me')).toBe('https://api.example.com/v1/auth/me');
  });

  it('buildLogoutUrl builds a logout URL with return_to', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://api.example.com',
    };
    const url = buildLogoutUrl('/home');
    expect(url).toContain('/logout');
    expect(url).toContain('return_to=');
    expect(url).toContain(encodeURIComponent('/home'));
  });

  it('buildLogoutUrl defaults return_to to /', () => {
    const url = buildLogoutUrl();
    expect(url).toContain(encodeURIComponent('/'));
  });

  it('buildLoginUrl includes return_to and frontend_origin', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://api.example.com',
    };
    const url = buildLoginUrl('/dashboard', 'https://app.example.com');
    expect(url).toContain('/login');
    expect(url).toContain('return_to=');
    expect(url).toContain(encodeURIComponent('/dashboard'));
    expect(url).toContain('frontend_origin=');
    expect(url).toContain(encodeURIComponent('https://app.example.com'));
  });
});

describe('exported constants', () => {
  it('SSO_REDIRECT_GUARD_KEY is a non-empty string', () => {
    expect(typeof SSO_REDIRECT_GUARD_KEY).toBe('string');
    expect(SSO_REDIRECT_GUARD_KEY.length).toBeGreaterThan(0);
  });

  it('LOGOUT_IN_PROGRESS_KEY is a non-empty string', () => {
    expect(typeof LOGOUT_IN_PROGRESS_KEY).toBe('string');
    expect(LOGOUT_IN_PROGRESS_KEY.length).toBeGreaterThan(0);
  });
});
