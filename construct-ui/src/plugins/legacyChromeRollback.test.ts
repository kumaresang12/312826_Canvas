import { afterEach, describe, expect, it, vi } from 'vitest';
import { shouldDeferPluginToLegacy } from './legacyChromeRollback';

describe('shouldDeferPluginToLegacy', () => {
  afterEach(() => {
    delete (globalThis as { __CANVAS_CONFIG__?: unknown }).__CANVAS_CONFIG__;
    delete (globalThis as { __RIAI_CONFIG__?: unknown }).__RIAI_CONFIG__;
    vi.unstubAllEnvs();
  });

  it('defers playground and dashboard when VITE_NEW_SIDEBAR is "false"', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'false',
    };
    expect(shouldDeferPluginToLegacy('riai-canvas-playground')).toBe(true);
    expect(shouldDeferPluginToLegacy('riai-dashboard')).toBe(true);
    expect(shouldDeferPluginToLegacy('legacy-web')).toBe(false);
  });

  it('does not defer shell plugins when new sidebar is active', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'true',
    };
    expect(shouldDeferPluginToLegacy('riai-canvas-playground')).toBe(false);
    expect(shouldDeferPluginToLegacy('riai-dashboard')).toBe(false);
  });
});
