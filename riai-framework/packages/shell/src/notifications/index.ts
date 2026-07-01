/**
 * @riai/canvas-shell/notifications — headless notification core + RIAI default panel.
 *
 * Two usage patterns:
 *
 * 1. Generic consumer — bring your own adapter:
 *    import { NotificationProvider, useNotificationPanel } from '@riai/canvas-shell/notifications'
 *
 * 2. RIAI consumer — use the batteries-included implementation:
 *    import { NotificationConfigProvider, useRiaiNotificationAdapter }
 *      from '@riai/canvas-shell/notifications'
 *
 * Types (ShellNotification, NotificationAdapter, etc.) live in '@riai/canvas-contracts'.
 */

// ── Config ─────────────────────────────────────────────────────────────────────
export type { NotificationConfig, TaskNavState } from './config/NotificationConfig';

// ── Context ────────────────────────────────────────────────────────────────────
export { NotificationProvider, useNotificationContext } from './context/NotificationProvider';
export { NotificationConfigProvider, useNotificationConfig } from './context/NotificationConfigContext';
export type { NotificationProviderProps } from './context/NotificationProvider';
export type { NotificationConfigProviderProps } from './context/NotificationConfigContext';

// ── Headless hooks ─────────────────────────────────────────────────────────────
export { useNotificationPanel } from './hooks/useNotificationPanel';
export { useNotifications } from './hooks/useNotifications';
export type { UseNotificationsResult } from './hooks/useNotifications';
export { useNotificationActions } from './hooks/useNotificationActions';
export { useNotificationRealtime } from './hooks/useNotificationRealtime';
export type { NotificationSocketStatus } from './hooks/useNotificationRealtime';

// ── RIAI types ─────────────────────────────────────────────────────────────────
export type {
  RiaiNotificationType,
  RiaiNotificationPriority,
  RiaiNotificationStatus,
  RiaiNotificationSortOption,
  RelatedObjectKind,
  NotificationTaskContext,
  NotificationExportContext,
  NotificationKeyDetail,
  RiaiNotification,
  RiaiNotificationsListResponse,
  RiaiNotificationsListParams,
  NotificationProjectOption,
} from './types/riai-notifications';
export { NOTIFICATIONS_PAGE_SIZE } from './types/riai-notifications';

// ── RIAI store ─────────────────────────────────────────────────────────────────
export { useRiaiNotificationStore } from './store/notificationStore';
export type {
  RiaiNotificationStore,
  RiaiNotificationFiltersState,
} from './store/notificationStore';

// ── RIAI adapter ───────────────────────────────────────────────────────────────
export { useRiaiNotificationAdapter } from './adapters/useRiaiNotificationAdapter';

// ── RIAI API (for direct use in N3 panel components) ──────────────────────────
export {
  fetchNotifications,
  fetchNotificationProjectOptions,
  markNotificationRead,
  markNotificationUnread,
  markAllNotificationsRead,
  fetchUnreadCount,
  hideNotification,
  deleteNotification,
} from './api/notifications-api';
export { downloadNotificationArtifact, exportArtifact } from './api/artifacts-api';
export type { ArtifactExportOptions, ArtifactExportResponse, ExportFormat } from './api/artifacts-api';

// ── Utils ──────────────────────────────────────────────────────────────────────
export { formatNotificationKeyDetailValue } from './utils/notificationDetailDisplay';
export { handleNotificationInviteResponse } from './utils/inviteResponse';
export type { NotificationToast } from './utils/inviteResponse';

// ── RIAI composed hooks (import these to build a custom renderer) ─────────────
export { useRiaiNotificationCenter } from './hooks/useRiaiNotificationCenter';
export type { RiaiNotificationCenterState } from './hooks/useRiaiNotificationCenter';
export { useRiaiNotificationActions } from './hooks/useRiaiNotificationActions';
export type { RiaiNotificationActionsState } from './hooks/useRiaiNotificationActions';

// ── RIAI panel components (N3 migration) ──────────────────────────────────────
export { RiaiNotificationPanel } from './components/RiaiNotificationPanel';
export { RiaiNotificationItem } from './components/RiaiNotificationItem';
export { RiaiNotificationDetail } from './components/RiaiNotificationDetail';
export { RiaiNotificationFilters } from './components/RiaiNotificationFilters';
export { RiaiNotificationSortDropdown, sortToLabel } from './components/RiaiNotificationSortDropdown';
export { NotificationIcon, iconKeyToComponent } from './components/notificationIcons';

// ── Mocks ──────────────────────────────────────────────────────────────────────
export { MOCK_NOTIFICATIONS, MOCK_PROJECT_OPTIONS } from './mocks/notificationFixtures';
