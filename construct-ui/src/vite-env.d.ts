/// <reference types="vite/client" />

interface ImportMetaEnv {
  // ── Auth ─────────────────────────────────────────────────────────────────
  readonly VITE_CANVAS_AUTH?: 'bff-cookie' | 'offline';
  readonly VITE_CANVAS_API_URL?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_API_PROXY_TARGET?: string;

  // ── Shell chrome ─────────────────────────────────────────────────────────
  readonly VITE_BASE_PATH?: string;
  readonly VITE_CANVAS_FLAGS?: string;
  readonly VITE_CANVAS_DEVPANEL?: string;
  readonly VITE_CANVAS_DISABLED_PLUGINS?: string;

  // ── Notifications ─────────────────────────────────────────────────────────
  // REST base URL for the notifications API. When unset: mock data is used.
  readonly VITE_NOTIFICATION_API_URL?: string;
  // WebSocket URL override. Derived from VITE_NOTIFICATION_API_URL when unset.
  readonly VITE_NOTIFICATION_WS_URL?: string;
  /**
   * Enables the shell-native notification implementation (N3).
   *
   * false (default) — shell bell stays inert; the legacy web/AppShell
   *   NotificationCenter renders via shim (unchanged UX).
   * true — shell bell gets the live adapter (badge + toggle); future
   *   AppNotificationCenter replaces the legacy panel.
   *
   * The Zustand store is always initialised regardless of this flag so
   * the shimmed legacy panel can load notifications in either state.
   */
  readonly VITE_NEW_NOTIFICATIONS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
