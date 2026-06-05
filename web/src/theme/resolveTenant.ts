import { getConfig } from '../config/runtime';
import type { TenantId, ThemeMode } from './types';

const TENANT_STORAGE_KEY = 'app-tenant-id';
const MODE_STORAGE_KEY = 'app-theme-mode';

/**
 * Resolve tenant for build-time / runtime config (pure themes.ts path).
 * Priority: localStorage (user override) → VITE_TENANT_ID / runtime config → default.
 */
export function resolveInitialTenantId(fallback: TenantId = 'default'): TenantId {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(TENANT_STORAGE_KEY);
    if (stored) return stored as TenantId;
  }

  const fromConfig = getConfig('VITE_TENANT_ID');
  if (fromConfig) return fromConfig as TenantId;

  return fallback;
}

export function resolveInitialThemeMode(fallback: ThemeMode = 'light'): ThemeMode {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  }
  return fallback;
}
