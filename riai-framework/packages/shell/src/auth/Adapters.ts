import type { AuthAdapter } from '@riai/canvas-contracts';
import { getConfig } from '../config/runtime';

/**
 * Factory that selects the correct auth adapter based on VITE_CANVAS_AUTH env var.
 *
 * 'offline' (default/local dev) → OfflineDevelopmentAdapter
 *   No BFF required. Returns stub dev@riai.local user immediately.
 *
 * 'bff-cookie' (production) → BffCookieAdapter
 *   Cookie-only browser session. BFF injects Bearer server-side.
 *   Browser never holds tokens — all auth is handled at the network layer.
 *
 * Future: add 'vscode' case for VSCode extension host environment.
 */
export async function getAvailableAdapters(): Promise<AuthAdapter> {
  const authConfig = getConfig('VITE_CANVAS_AUTH') ?? 'offline';

  if (authConfig === 'offline' || authConfig == null) {
    const { OfflineDevelopmentAdapter } = await import('./adapters/OfflineDevelopmentAdapter');
    return new OfflineDevelopmentAdapter();
  }

  if (authConfig === 'bff-cookie') {
    const { BffCookieAdapter } = await import('./adapters/BffCookieAdapter');
    return new BffCookieAdapter();
  }

  throw new Error(
    `[Canvas Auth] Unknown adapter: "${authConfig}". ` +
      `Set VITE_CANVAS_AUTH to "bff-cookie" or "offline".`,
  );
}
