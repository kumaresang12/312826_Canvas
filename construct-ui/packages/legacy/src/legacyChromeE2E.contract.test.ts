/**
 * Contract: when VITE_NEW_SIDEBAR=false, playground AppShell must show legacy
 * Header + Sidebar again (they were removed during shell migration under the
 * assumption construct-ui always owns chrome).
 *
 * This file documents the restore points; AppShell itself is too heavy to mount
 * in unit tests. Keep in sync with web/src/components/AppShell.tsx.
 */
import { describe, expect, it } from 'vitest';
import { isLegacySidebarEnabled } from './isLegacySidebarEnabled';

describe('legacy chrome end-to-end contract', () => {
  it('legacy flag means hideLegacyChrome is false (AppShell shows Header/Sidebar)', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'false',
    };
    // LegacyApp: hideLegacyChrome = !isLegacySidebarEnabled()
    expect(!isLegacySidebarEnabled()).toBe(false);
    delete (globalThis as { __CANVAS_CONFIG__?: unknown }).__CANVAS_CONFIG__;
  });

  it('new sidebar flag means hideLegacyChrome is true (shell owns chrome)', () => {
    (globalThis as { __CANVAS_CONFIG__: Record<string, string> }).__CANVAS_CONFIG__ = {
      VITE_NEW_SIDEBAR: 'true',
    };
    expect(!isLegacySidebarEnabled()).toBe(true);
    delete (globalThis as { __CANVAS_CONFIG__?: unknown }).__CANVAS_CONFIG__;
  });
});
