import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getMicrositeUrl } from './getMicrositeUrl';

describe('getMicrositeUrl', () => {
  beforeEach(() => {
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('reads VITE_MICROSITE_URL from __RIAI_CONFIG__ and strips trailing slash', () => {
    vi.stubEnv('VITE_MICROSITE_URL', '');
    (globalThis as { __RIAI_CONFIG__: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_MICROSITE_URL: 'https://example.com/riai/microsite/home/',
    };
    expect(getMicrositeUrl()).toBe('https://example.com/riai/microsite/home');
  });

  it('returns empty string when unset', () => {
    vi.stubEnv('VITE_MICROSITE_URL', '');
    expect(getMicrositeUrl()).toBe('');
  });
});
