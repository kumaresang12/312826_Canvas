/**
 * Notifications API client.
 *
 * Requires VITE_NOTIFICATION_API_URL. Returns empty results when the URL is not configured.
 */

import { authFetch } from './auth-fetch';
import { getConfig } from '../config/runtime';
import type {
  Notification,
  NotificationExportContext,
  NotificationKeyDetail,
  NotificationPriority,
  NotificationStatus,
  NotificationTaskContext,
  NotificationsListParams,
  NotificationsListResponse,
  NotificationType,
} from '../types/notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/notifications';

export interface NotificationProjectOption {
  id: string;
  name: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getNotifBaseUrl(): string {
  return getConfig('VITE_NOTIFICATION_API_URL').trim();
}

function isRealApiConfigured(): boolean {
  return getNotifBaseUrl() !== '';
}

function emptyNotificationsResponse(pageSize: number): NotificationsListResponse {
  return {
    items: [],
    total: 0,
    pageSize,
    nextPage: undefined,
    nextCursor: undefined,
  };
}

function assertNotificationApiConfigured(action: string): void {
  if (!isRealApiConfigured()) {
    throw new Error(
      `Notification API is not configured (VITE_NOTIFICATION_API_URL). Cannot ${action}.`,
    );
  }
}

function authHeaders(userId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (userId) headers['X-User-ID'] = userId;
  return headers;
}

function keyDetailValue(keyDetails: NotificationKeyDetail[], label: string): string {
  const target = label.trim().toLowerCase();
  return keyDetails.find((detail) => detail.label.trim().toLowerCase() === target)?.value?.trim() ?? '';
}

function normalizeTaskStatus(value: string): NotificationTaskContext['taskStatus'] {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, '_');
  if (normalized === 'completed') return 'completed';
  if (normalized === 'in_progress') return 'in_progress';
  if (normalized === 'reassigned') return 'reassigned';
  if (normalized === 'cancelled') return 'cancelled';
  return 'pending';
}

function buildTaskContext(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  notificationType: NotificationType,
  fallbackProjectId: string,
  fallbackProjectName: string
): NotificationTaskContext | undefined {
  const projectId =
    String(
      keyDetailValue(keyDetails, 'Project ID') ||
      raw.project_id ||
      fallbackProjectId
    ).trim();
  const chatId =
    String(
      keyDetailValue(keyDetails, 'Chat ID') ||
      raw.chat_id ||
      ''
    ).trim();
  const projectName =
    keyDetailValue(keyDetails, 'Project') ||
    fallbackProjectName;
  const journeyId =
    keyDetailValue(keyDetails, 'Journey ID') ||
    String(raw.journey_id ?? '').trim();
  const phaseId =
    keyDetailValue(keyDetails, 'Phase ID') ||
    String(raw.phase_id ?? '').trim();
  const phaseName =
    keyDetailValue(keyDetails, 'Phase') ||
    String(raw.phase_name ?? '').trim();
  const stepId =
    keyDetailValue(keyDetails, 'Step ID') ||
    String(raw.step_id ?? '').trim();
  const stepName =
    keyDetailValue(keyDetails, 'Step') ||
    String(raw.step_name ?? '').trim();
  const taskId =
    keyDetailValue(keyDetails, 'Task ID') ||
    String(raw.task_id ?? '').trim();
  const taskStatus = normalizeTaskStatus(
    keyDetailValue(keyDetails, 'Task status') ||
    String(raw.task_status ?? '')
  );

  const hasContext = Boolean(projectId || chatId || journeyId || phaseId || stepId || taskId);
  const isTaskNotification = notificationType === 'task_assigned' || notificationType === 'task_unassigned';
  if (!hasContext && !isTaskNotification) {
    return undefined;
  }

  return {
    projectId: projectId || fallbackProjectId,
    chatId: chatId || undefined,
    projectName: projectName || undefined,
    journeyId: journeyId || undefined,
    phaseId: phaseId || undefined,
    phaseName: phaseName || undefined,
    stepId: stepId || undefined,
    stepName: stepName || undefined,
    taskId: taskId || undefined,
    taskStatus,
  };
}

function inferExportFormatFromKey(keyValue: string): NotificationExportContext['exportFormat'] | undefined {
  const lower = keyValue.trim().toLowerCase();
  if (!lower) return undefined;
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'ppt';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'docx';
  if (lower.endsWith('.json')) return 'json';
  return undefined;
}

function buildExportContext(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  notificationType: NotificationType
): NotificationExportContext | undefined {
  if (notificationType !== 'tool_completed') {
    return undefined;
  }

  const artifactId = String(
    keyDetailValue(keyDetails, 'Artifact') ||
    raw.artifact_id ||
    ''
  ).trim();

  if (!artifactId) {
    return undefined;
  }

  const keyPath = keyDetailValue(keyDetails, 'Key');
  const fileNameFromKey = keyPath ? keyPath.split('/').pop() || '' : '';
  const exportFormat = inferExportFormatFromKey(keyPath);
  const bucket = keyDetailValue(keyDetails, 'Bucket') || String(raw.bucket ?? '').trim() || undefined;

  return {
    artifactId,
    fileName: fileNameFromKey || undefined,
    exportFormat,
    bucket: bucket || undefined,
    storageKey: keyPath || undefined,
  };
}

/** Map a raw notification record from the backend to the frontend Notification type. */
function mapBackendNotification(raw: Record<string, unknown>): Notification {
  const priority = String(raw.priority ?? 'medium');
  const mappedPriority: NotificationPriority =
    priority === 'high' ? 'High' : priority === 'low' ? 'Low' : 'Medium';

  const isRead = raw.read === true;
  const status: NotificationStatus = isRead ? 'read' : 'unread';

  const id = String(raw.id ?? '');
  const entityId = String(raw.entity_id ?? id);
  const notificationType = (raw.type as NotificationType) ?? 'mention_or_collaboration';
  const keyDetailsRaw = Array.isArray(raw.key_details) ? raw.key_details : [];
  const keyDetails: NotificationKeyDetail[] = keyDetailsRaw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item) => ({
      label: String(item.label ?? ''),
      value: String(item.value ?? ''),
    }))
    .filter((item) => item.label !== '' || item.value !== '');
  const projectNameFromDetails = keyDetails.find((d) => d.label.toLowerCase() === 'project')?.value ?? '';
  const projectDisplayName = String(
    raw.project_name ?? raw.entity_name ?? projectNameFromDetails ?? raw.org_name ?? ''
  );
  const taskContext = buildTaskContext(
    raw,
    keyDetails,
    notificationType,
    entityId,
    projectDisplayName
  );
  const exportContext = buildExportContext(raw, keyDetails, notificationType);
  const resolvedProjectId =
    taskContext?.projectId?.trim() ||
    String(raw.project_id ?? '').trim() ||
    entityId;

  return {
    id,
    type: notificationType,
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    createdAt: String(raw.created_at ?? new Date().toISOString()),
    priority: mappedPriority,
    status,
    relatedObject: {
      kind: 'project',
      id: entityId,
      name: projectDisplayName,
      projectName: projectDisplayName,
    },
    actor: String(raw.actor_name ?? ''),
    detailBody: String(raw.detail_body ?? ''),
    keyDetails,
    taskContext,
    exportContext,
    projectId: resolvedProjectId,
    icon: String(raw.type ?? 'alert'),
    raw,
  };
}

async function fetchNotificationsPageFromRealApi(
  base: string,
  page: number,
  pageSize: number,
  params: NotificationsListParams,
  userId?: string
): Promise<{
  items: Notification[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}> {
  const url = new URL(`${base}/api/v1/notifications`);

  url.searchParams.set('page', String(page));
  url.searchParams.set('page_size', String(pageSize));
  url.searchParams.set('sort', params.sortBy === 'oldest_first' ? 'oldest' : 'newest');

  params.types?.forEach((t) => url.searchParams.append('type', t));
  params.priorities?.forEach((p) => url.searchParams.append('priority', p.toLowerCase()));
  if (params.status) url.searchParams.set('status', params.status);
  if (params.search) url.searchParams.set('search', params.search);

  const res = await authFetch(url.toString(), { headers: authHeaders(userId) });
  if (!res.ok) throw new Error(`fetchNotifications: ${res.status} ${res.statusText}`);

  const json = await res.json() as {
    items: Record<string, unknown>[];
    total: number;
    page: number;
    page_size: number;
    has_more: boolean;
  };

  return {
    items: json.items.map(mapBackendNotification),
    total: json.total ?? 0,
    page: json.page ?? page,
    pageSize: json.page_size ?? pageSize,
    hasMore: Boolean(json.has_more),
  };
}

async function fetchNotificationsWithClientProjectFiltering(
  params: NotificationsListParams,
  userId?: string
): Promise<NotificationsListResponse> {
  const base = getNotifBaseUrl();
  const serverPageSize = 100;
  const requestedPage = params.page ?? 1;
  const requestedPageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;

  const allItems: Notification[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const chunk = await fetchNotificationsPageFromRealApi(base, page, serverPageSize, params, userId);
    allItems.push(...chunk.items);
    hasMore = chunk.hasMore;
    page += 1;
  }

  const filtered = allItems.filter((item) => params.projectIds!.includes(item.projectId));

  const start = (requestedPage - 1) * requestedPageSize;
  const items = filtered.slice(start, start + requestedPageSize);
  const hasNextPage = start + items.length < filtered.length;

  return {
    items,
    total: filtered.length,
    pageSize: requestedPageSize,
    nextPage: hasNextPage ? requestedPage + 1 : undefined,
    nextCursor: hasNextPage ? `page_${requestedPage + 1}` : undefined,
  };
}

function buildUniqueProjectOptions(items: Notification[]): NotificationProjectOption[] {
  const deduped = new Map<string, NotificationProjectOption>();

  for (const item of items) {
    const name = item.relatedObject.projectName?.trim() || item.relatedObject.name?.trim() || '';
    if (!name) continue;
    const dedupeKey = name.toLowerCase();
    if (!deduped.has(dedupeKey)) {
      deduped.set(dedupeKey, {
        id: item.projectId,
        name,
      });
    }
  }

  return [...deduped.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API functions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch paginated notifications from the notification service.
 * Pass `userId` so the backend scopes results to the authenticated user.
 */
export async function fetchNotifications(
  params: NotificationsListParams,
  userId?: string
): Promise<NotificationsListResponse> {
  const pageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;
  if (!isRealApiConfigured()) {
    return emptyNotificationsResponse(pageSize);
  }

  if (params.projectIds?.length) {
    return fetchNotificationsWithClientProjectFiltering(params, userId);
  }

  const base = getNotifBaseUrl();
  const requestedPage = params.page ?? 1;
  const requestedPageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;
  const chunk = await fetchNotificationsPageFromRealApi(
    base,
    requestedPage,
    requestedPageSize,
    params,
    userId
  );

  return {
    items: chunk.items,
    total: chunk.total,
    pageSize: chunk.pageSize,
    nextPage: chunk.hasMore ? chunk.page + 1 : undefined,
    nextCursor: chunk.hasMore ? `page_${chunk.page + 1}` : undefined,
  };
}

/**
 * Fetch unique project names from notification data for project filter options.
 * Deduplication is based on project name (case-insensitive).
 */
export async function fetchNotificationProjectOptions(userId?: string): Promise<NotificationProjectOption[]> {
  if (!isRealApiConfigured()) {
    return [];
  }

  const base = getNotifBaseUrl();
  const allItems: Notification[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const url = new URL(`${base}/api/v1/notifications`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('page_size', '100');
    url.searchParams.set('sort', 'newest');

    const res = await authFetch(url.toString(), { headers: authHeaders(userId) });
    if (!res.ok) {
      throw new Error(`fetchNotificationProjectOptions: ${res.status} ${res.statusText}`);
    }

    const json = await res.json() as {
      items: Record<string, unknown>[];
      has_more: boolean;
    };

    allItems.push(...json.items.map(mapBackendNotification));
    hasMore = Boolean(json.has_more);
    page += 1;
  }

  return buildUniqueProjectOptions(allItems);
}

/** Mark a single notification as read. */
export async function markNotificationRead(id: string, userId?: string): Promise<void> {
  assertNotificationApiConfigured('mark notification as read');
  const base = getNotifBaseUrl();
  try {
    const res = await authFetch(`${base}/api/v1/notifications/${id}/read`, {
      method: 'PATCH',
      headers: authHeaders(userId),
    });
    if (!res.ok) {
      throw new Error(`Failed to mark notification as read: ${res.status} ${res.statusText}`);
    }
  } catch (error) {
    console.error(`Error marking notification ${id} as read:`, error);
    throw error;
  }
}

/** Mark a single notification as unread. */
export async function markNotificationUnread(id: string, userId?: string): Promise<void> {
  assertNotificationApiConfigured('mark notification as unread');
  const base = getNotifBaseUrl();
  try {
    const res = await authFetch(`${base}/api/v1/notifications/${id}/unread`, {
      method: 'PATCH',
      headers: authHeaders(userId),
    });
    if (!res.ok) {
      throw new Error(`Failed to mark notification as unread: ${res.status} ${res.statusText}`);
    }
  } catch (error) {
    console.error(`Error marking notification ${id} as unread:`, error);
    throw error;
  }
}

/** Mark all notifications as read. */
export async function markAllNotificationsRead(userId?: string): Promise<void> {
  assertNotificationApiConfigured('mark all notifications as read');
  const base = getNotifBaseUrl();
  try {
    const res = await authFetch(`${base}/api/v1/notifications/mark-all-read`, {
      method: 'POST',
      headers: authHeaders(userId),
    });
    if (!res.ok) {
      throw new Error(`Failed to mark all notifications as read: ${res.status} ${res.statusText}`);
    }
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    throw error;
  }
}

/** Get unread notification count. */
export async function fetchUnreadCount(userId?: string): Promise<number> {
  if (!isRealApiConfigured()) {
    return 0;
  }
  const base = getNotifBaseUrl();
  try {
    const res = await authFetch(`${base}/api/v1/notifications/unread-count`, {
      headers: authHeaders(userId),
    });
    if (!res.ok) {
      console.warn(`Failed to fetch unread count: ${res.status} ${res.statusText}`);
      return 0;
    }
    const json = await res.json() as { count: number };
    return json.count ?? 0;
  } catch (error) {
    console.error('Error fetching unread notification count:', error);
    return 0;
  }
}

/** Hide (soft-delete) a notification. */
export async function hideNotification(id: string, userId?: string): Promise<void> {
  assertNotificationApiConfigured('delete notification');
  const base = getNotifBaseUrl();
  try {
    const res = await authFetch(`${base}/api/v1/notifications/${id}`, {
      method: 'DELETE',
      headers: authHeaders(userId),
    });
    if (!res.ok) {
      throw new Error(`Failed to delete notification: ${res.status} ${res.statusText}`);
    }
  } catch (error) {
    console.error(`Error deleting notification ${id}:`, error);
    throw error;
  }
}

/** Delete a notification (alias for hide; backend uses soft-delete). */
export async function deleteNotification(id: string, userId?: string): Promise<void> {
  return hideNotification(id, userId);
}
