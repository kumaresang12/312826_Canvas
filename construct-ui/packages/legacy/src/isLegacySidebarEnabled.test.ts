import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLegacySidebarEnabled } from './isLegacySidebarEnabled';

describe('isLegacySidebarEnabled', () => {
  afterEach(() => {
    delete (globalThis as { __CANVAS_CONFIG__?: unknown }).__CANVAS_CONFIG__;
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.unstubAllEnvs();
  });

  it('returns true when __CANVAS_CONFIG__.VITE_NEW_SIDEBAR is "false"', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'false',
    };
    expect(isLegacySidebarEnabled()).toBe(true);
  });

  it('returns false when __CANVAS_CONFIG__.VITE_NEW_SIDEBAR is "true"', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'true',
    };
    expect(isLegacySidebarEnabled()).toBe(false);
  });

  it('prefers __CANVAS_CONFIG__ over import.meta.env', () => {
    vi.stubEnv('VITE_NEW_SIDEBAR', 'false');
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'true',
    };
    expect(isLegacySidebarEnabled()).toBe(false);
  });

  it('falls back to __RIAI_CONFIG__ when canvas config has no flag', () => {
    (globalThis as { __RIAI_CONFIG__: Record<string, string> }).__RIAI_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'false',
    };
    expect(isLegacySidebarEnabled()).toBe(true);
  });
});
