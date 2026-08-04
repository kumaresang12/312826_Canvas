import { NotificationCenter } from '../../../web/src/components/NotificationCenter';
import { AuthProvider } from '../../packages/legacy/src/shims/auth/AuthProvider';

/**
 * Hosts the legacy NotificationCenter at shell layout level so the panel works
 * on every route (not only when the legacy plugin tree is mounted).
 *
 * The expanded portal target (`#notification-expanded-root`) lives in AppLayout
 * so it can sit in the flex column under the header with correct sizing.
 *
 * Must wrap NotificationCenter in the legacy AuthProvider shim —
 * useNotificationRealtime → useAuth requires that context. AppLayout sits
 * under CanvasProvider, so the shim can read shell auth; without this wrap
 * /home crashes with "useAuth must be used within an AuthProvider".
 */
export function AppNotificationHost() {
  return (
    <AuthProvider>
      <NotificationCenter />
    </AuthProvider>
  );
}
