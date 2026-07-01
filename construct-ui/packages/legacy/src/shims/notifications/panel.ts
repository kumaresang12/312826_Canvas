/**
 * Shim for web/src/components/NotificationCenter/index.
 *
 * Redirected by the legacyNotificationShim Vite plugin.
 * AppShell.tsx and Layout.tsx import { NotificationCenter } from "./NotificationCenter"
 * and receive RiaiNotificationPanel under that name, so they continue to compile and
 * render during the N3 migration without any change to those files.
 *
 * When VITE_NEW_NOTIFICATIONS=true, AppNotificationCenter mounts RiaiNotificationPanel
 * directly; this shim ensures the legacy import path also works as a fallback.
 */
export { RiaiNotificationPanel as NotificationCenter } from '@riai/canvas-shell';
