import { afterEach, describe, expect, it } from 'vitest';
import { getApiBaseUrl } from './getApiBaseUrl';

describe('getApiBaseUrl', () => {
  afterEach(() => {
    delete (globalThis as { __CANVAS_CONFIG__?: unknown }).__CANVAS_CONFIG__;
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
  });

  it('prefers runtime __CANVAS_CONFIG__.VITE_CANVAS_API_URL (prod config.js)', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_CANVAS_API_URL: 'https://dev01.example.com/riai/canvas-backend/',
    };

    expect(getApiBaseUrl()).toBe('https://dev01.example.com/riai/canvas-backend');
  });

  it('falls back to __RIAI_CONFIG__.VITE_API_BASE_URL', () => {
    (globalThis as { __RIAI_CONFIG__: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_API_BASE_URL: 'https://dev01.example.com/riai/canvas-backend',
    };

    expect(getApiBaseUrl()).toBe('https://dev01.example.com/riai/canvas-backend');
  });
});
