/**
 * Legacy sidebar rollback flag.
 * Deploy: window.__CANVAS_CONFIG__ / __RIAI_CONFIG__ from k8s config.js
 * Local:  import.meta.env.VITE_NEW_SIDEBAR
 * Only the string "false" enables legacy web/ chrome.
 */
export function isLegacySidebarEnabled(): boolean {
  const g = globalThis as {
    __CANVAS_CONFIG__?: Record<string, string>;
    __RIAI_CONFIG__?: Record<string, string>;
  };
  const runtime =
    g.__CANVAS_CONFIG__?.VITE_NEW_SIDEBAR ?? g.__RIAI_CONFIG__?.VITE_NEW_SIDEBAR;
  const value = runtime ?? (import.meta.env.VITE_NEW_SIDEBAR as string | undefined);
  return value === 'false';
}
