/**
 * Notifications API client.
 * Currently uses mock data; replace fetch calls with real endpoints when backend is ready.
 * Response structure matches NotificationsListResponse for easy swap.
 */

import { MOCK_NOTIFICATIONS } from '../mocks/notificationFixtures';
import type {
  Notification,
  NotificationsListParams,
  NotificationsListResponse,
} from '../types/notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/notifications';

const PAGE_SIZE = NOTIFICATIONS_PAGE_SIZE;

function applyFiltersAndSort(
  items: Notification[],
  params: NotificationsListParams
): Notification[] {
  let list = [...items];

  if (params.search?.trim()) {
    const q = params.search.toLowerCase().trim();
    list = list.filter(
      (n) =>
        n.title.toLowerCase().includes(q) || n.description.toLowerCase().includes(q)
    );
  }
  if (params.projectIds?.length) {
    list = list.filter((n) => params.projectIds!.includes(n.projectId));
  }
  if (params.types?.length) {
    list = list.filter((n) => params.types!.includes(n.type));
  }
  if (params.priorities?.length) {
    list = list.filter((n) => params.priorities!.includes(n.priority));
  }
  if (params.status) {
    list = list.filter((n) => n.status === params.status);
  }

  const sortBy = params.sortBy ?? 'newest_first';
  list.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (sortBy === 'oldest_first') return ta - tb;
    return tb - ta; // newest_first (default)
  });

  return list;
}

/**
 * Fetch paginated notifications. Response structure matches backend contract.
 */
export async function fetchNotifications(
  params: NotificationsListParams
): Promise<NotificationsListResponse> {
  await new Promise((r) => setTimeout(r, 150));

  const fullList = applyFiltersAndSort(MOCK_NOTIFICATIONS, {
    ...params,
    pageSize: params.pageSize ?? PAGE_SIZE,
  });
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? PAGE_SIZE;
  const start = (page - 1) * pageSize;
  const items = fullList.slice(start, start + pageSize);
  const total = fullList.length;
  const hasMore = start + items.length < total;
  const nextPage = hasMore ? page + 1 : undefined;

  return {
    items,
    total,
    pageSize,
    nextPage,
    nextCursor: hasMore ? `page_${page + 1}` : undefined,
  };
}

/**
 * Mark a single notification as read. In real API: PATCH /notifications/:id { status: 'read' }
 */
export async function markNotificationRead(id: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 80));
  const n = MOCK_NOTIFICATIONS.find((x) => x.id === id);
  if (n) n.status = 'read';
}

/**
 * Mark a single notification as unread. In real API: PATCH /notifications/:id { status: 'unread' }
 */
export async function markNotificationUnread(id: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 80));
  const n = MOCK_NOTIFICATIONS.find((x) => x.id === id);
  if (n) n.status = 'unread';
}

/**
 * Mark all notifications as read. In real API: POST /notifications/mark-all-read
 */
export async function markAllNotificationsRead(): Promise<void> {
  await new Promise((r) => setTimeout(r, 100));
  MOCK_NOTIFICATIONS.forEach((n) => {
    n.status = 'read';
  });
}

/**
 * Get unread count for badge. In real API: GET /notifications/unread-count
 */
export async function fetchUnreadCount(): Promise<number> {
  await new Promise((r) => setTimeout(r, 50));
  return MOCK_NOTIFICATIONS.filter((n) => n.status === 'unread').length;
}

/**
 * Hide a notification (remove from user's list). In real API: PATCH /notifications/:id { hidden: true } or equivalent.
 */
export async function hideNotification(id: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 80));
  const idx = MOCK_NOTIFICATIONS.findIndex((x) => x.id === id);
  if (idx !== -1) MOCK_NOTIFICATIONS.splice(idx, 1);
}

/**
 * Delete a notification. In real API: DELETE /notifications/:id
 */
export async function deleteNotification(id: string): Promise<void> {
  await new Promise((r) => setTimeout(r, 80));
  const idx = MOCK_NOTIFICATIONS.findIndex((x) => x.id === id);
  if (idx !== -1) MOCK_NOTIFICATIONS.splice(idx, 1);
}
