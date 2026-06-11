// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { getConfig } from './runtime';

describe('getConfig', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__;
    delete (window as unknown as Record<string, unknown>).__RIAI_CONFIG__;
  });

  it('returns undefined when the key is not set anywhere', () => {
    expect(getConfig('VITE_CANVAS_AUTH')).toBeUndefined();
  });

  it('reads from window.__CANVAS_CONFIG__ first', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://canvas-api.example.com',
    };
    expect(getConfig('VITE_CANVAS_API_URL')).toBe('https://canvas-api.example.com');
  });

  it('skips window.__CANVAS_CONFIG__ if value is empty string', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: '',
    };
    expect(getConfig('VITE_CANVAS_API_URL')).toBeUndefined();
  });

  it('reads the legacy key from window.__RIAI_CONFIG__ as fallback for VITE_CANVAS_API_URL', () => {
    (window as unknown as Record<string, unknown>).__RIAI_CONFIG__ = {
      VITE_API_BASE_URL: 'https://legacy-api.example.com',
    };
    expect(getConfig('VITE_CANVAS_API_URL')).toBe('https://legacy-api.example.com');
  });

  it('returns undefined for a legacy-mapped key when legacy config is also absent', () => {
    expect(getConfig('VITE_CANVAS_API_URL')).toBeUndefined();
  });

  it('returns undefined for a key that has no legacy mapping', () => {
    expect(getConfig('VITE_CANVAS_FLAGS')).toBeUndefined();
  });

  it('prefers window.__CANVAS_CONFIG__ over window.__RIAI_CONFIG__', () => {
    (window as unknown as Record<string, unknown>).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://canvas.example.com',
    };
    (window as unknown as Record<string, unknown>).__RIAI_CONFIG__ = {
      VITE_API_BASE_URL: 'https://legacy.example.com',
    };
    expect(getConfig('VITE_CANVAS_API_URL')).toBe('https://canvas.example.com');
  });
});
