/**
 * Shim for web/src/stores/notificationStore.
 *
 * Redirected by the legacyNotificationShim Vite plugin in construct-ui/vite.config.ts.
 * Re-exports the shell's Zustand store so legacy web/ components (AppShell, Header,
 * Sidebar, NotificationCenter) continue to work during the N2→N3 migration without
 * any change to those files.
 *
 * canvasHostStoreRegistry also imports useNotificationStore — the Zustand store
 * shape (getState, subscribe) is identical so federation keeps working.
 *
 * See spec/notifications-migration.md §N2 for the shim strategy.
 */

export {
  useRiaiNotificationStore as useNotificationStore,
  type RiaiNotificationStore as NotificationStore,
  type RiaiNotificationFiltersState as NotificationFiltersState,
} from '@riai/canvas-shell/notifications';

// Re-export NotificationToast shape (used in AppShell inviteResponseToast)
export type { NotificationToast } from '@riai/canvas-shell/notifications';
