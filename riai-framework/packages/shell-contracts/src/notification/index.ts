export type NotificationStatus = 'read' | 'unread';
export type NotificationPriority = 'high' | 'medium' | 'low';

/**
 * Minimum shape the shell needs to render a notification.
 * Products extend this (e.g. RiaiNotification in @riai/canvas-shell/notifications).
 */
export interface ShellNotification {
  id: string;
  title: string;
  description?: string;
  createdAt: string; // ISO 8601
  status: NotificationStatus;
  priority?: NotificationPriority;
  /** Shell maps this key to a generic icon; products override rendering via renderItem. */
  iconKey?: string;
}

export interface NotificationPage {
  items: ShellNotification[];
  hasMore: boolean;
  nextCursor?: string;
}

/**
 * Contract between the shell header/panel chrome and a product's notification backend.
 *
 * Implement this and pass it to CanvasProvider (via ShellBranding.notifications) to
 * activate the bell badge and notification panel. Without an adapter the bell is inert.
 *
 * @example
 *   const adapter = useRiaiNotificationAdapter(); // from @riai/canvas-shell
 *   <CanvasProvider branding={{ notifications: adapter }}>
 */
export interface NotificationAdapter {
  // ── Panel state (reactive) ─────────────────────────────────────────────────
  readonly unreadCount: number;
  readonly isOpen: boolean;
  toggle(): void;
  open(): void;
  close(): void;

  // ── Data ──────────────────────────────────────────────────────────────────
  /** Initial or refresh load. Returns first page. */
  loadNotifications(): Promise<NotificationPage>;
  /** Append next page. No-op if hasMore is false. */
  loadMore(): Promise<void>;

  // ── Actions ───────────────────────────────────────────────────────────────
  markRead(id: string): Promise<void>;
  markUnread(id: string): Promise<void>;
  markAllRead(): Promise<void>;
  hide(id: string): Promise<void>;
}
