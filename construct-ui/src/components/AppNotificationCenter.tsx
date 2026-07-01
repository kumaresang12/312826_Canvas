import { RiaiNotificationPanel } from '@riai/canvas-shell';

/**
 * Mounts the shell-native notification panel when VITE_NEW_NOTIFICATIONS=true.
 * RiaiNotificationPanel calls useRiaiNotificationCenter internally, which
 * starts the WS connection — so the panel always mounts (WS stays live even
 * when closed) and handles its own open/close visibility.
 *
 * When the flag is off this returns null and the legacy web/ NotificationCenter
 * continues to serve via the legacyNotificationShim Vite plugin.
 */
export function AppNotificationCenter() {
  if (import.meta.env.VITE_NEW_NOTIFICATIONS !== 'true') return null;
  return <RiaiNotificationPanel />;
}
