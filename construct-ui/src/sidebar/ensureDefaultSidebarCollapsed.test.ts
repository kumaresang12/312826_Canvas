import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  ensureDefaultSidebarCollapsed,
  RIAI_SIDEBAR_COLLAPSED_KEY,
} from './ensureDefaultSidebarCollapsed';

describe('ensureDefaultSidebarCollapsed', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
    });
  });

  it('seeds collapsed=true when key is missing', () => {
    ensureDefaultSidebarCollapsed();
    expect(store.get(RIAI_SIDEBAR_COLLAPSED_KEY)).toBe('true');
  });

  it('does not overwrite an existing preference', () => {
    store.set(RIAI_SIDEBAR_COLLAPSED_KEY, 'false');
    ensureDefaultSidebarCollapsed();
    expect(store.get(RIAI_SIDEBAR_COLLAPSED_KEY)).toBe('false');
  });

  it('uses a custom storage key when provided', () => {
    ensureDefaultSidebarCollapsed('custom-key');
    expect(store.get('custom-key')).toBe('true');
    expect(store.has(RIAI_SIDEBAR_COLLAPSED_KEY)).toBe(false);
  });
});
