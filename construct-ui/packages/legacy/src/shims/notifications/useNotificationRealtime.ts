/**
 * Shim for web/src/hooks/useNotificationRealtime.
 *
 * Redirected by the legacyNotificationShim Vite plugin in construct-ui/vite.config.ts.
 * The shell's hook requires a <NotificationConfigProvider> ancestor, which is
 * mounted in construct-ui/src/App.tsx before the legacy plugin renders.
 *
 * See spec/notifications-migration.md §N2 for the shim strategy.
 */

export {
  useNotificationRealtime,
  type NotificationSocketStatus,
} from '@riai/canvas-shell/notifications';
