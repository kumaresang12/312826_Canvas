import type { NotificationConfig } from '../config/NotificationConfig';
import type {
  RiaiNotification,
  RiaiNotificationsListResponse,
  RiaiNotificationsListParams,
  NotificationProjectOption,
} from '../types/riai-notifications';
import { NOTIFICATIONS_PAGE_SIZE } from '../types/riai-notifications';
import { mapBackendNotification } from './mapBackendNotification';
import { MOCK_NOTIFICATIONS, MOCK_PROJECT_OPTIONS } from '../mocks/notificationFixtures';

// ── Auth fetch helper ─────────────────────────────────────────────────────────

function shellFetch(url: string, config: NotificationConfig, init: RequestInit = {}): Promise<Response> {
  const token = config.getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(url, { ...init, headers });
}

function getApiBase(config: NotificationConfig): string {
  return (config.apiBaseUrl ?? '').replace(/\/$/, '');
}

function useMock(config: NotificationConfig): boolean {
  return config.mock === true || !config.apiBaseUrl;
}

// ── Real API helpers ──────────────────────────────────────────────────────────

async function fetchPageFromApi(
  base: string,
  page: number,
  pageSize: number,
  params: RiaiNotificationsListParams,
  config: NotificationConfig,
): Promise<{ items: RiaiNotification[]; total: number; page: number; pageSize: number; hasMore: boolean }> {
  const url = new URL(`${base}/api/v1/notifications`);
  url.searchParams.set('page', String(page));
  url.searchParams.set('page_size', String(pageSize));
  url.searchParams.set('sort', params.sortBy === 'oldest_first' ? 'oldest' : 'newest');
  params.types?.forEach((t) => url.searchParams.append('type', t));
  params.priorities?.forEach((p) => url.searchParams.append('priority', p.toLowerCase()));
  if (params.status) url.searchParams.set('status', params.status);
  if (params.search) url.searchParams.set('search', params.search);

  const res = await shellFetch(url.toString(), config);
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

async function fetchWithClientProjectFilter(
  params: RiaiNotificationsListParams,
  config: NotificationConfig,
): Promise<RiaiNotificationsListResponse> {
  const base = getApiBase(config);
  const serverPageSize = 100;
  const requestedPage = params.page ?? 1;
  const requestedPageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;

  const allItems: RiaiNotification[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const chunk = await fetchPageFromApi(base, page, serverPageSize, params, config);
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

// ── Mock fallback ─────────────────────────────────────────────────────────────

function applyFiltersAndSort(
  items: RiaiNotification[],
  params: RiaiNotificationsListParams,
): RiaiNotification[] {
  let list = [...items];

  if (params.search?.trim()) {
    const q = params.search.toLowerCase().trim();
    list = list.filter(
      (n) => n.title.toLowerCase().includes(q) || n.description.toLowerCase().includes(q),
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
    return sortBy === 'oldest_first' ? ta - tb : tb - ta;
  });

  return list;
}

function mockFetchNotifications(params: RiaiNotificationsListParams): RiaiNotificationsListResponse {
  const fullList = applyFiltersAndSort(MOCK_NOTIFICATIONS, params);
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;
  const start = (page - 1) * pageSize;
  const items = fullList.slice(start, start + pageSize);
  const hasMore = start + items.length < fullList.length;
  return {
    items,
    total: fullList.length,
    pageSize,
    nextPage: hasMore ? page + 1 : undefined,
    nextCursor: hasMore ? `page_${page + 1}` : undefined,
  };
}

// ── Project options helper ────────────────────────────────────────────────────

function buildUniqueProjectOptions(items: RiaiNotification[]): NotificationProjectOption[] {
  const deduped = new Map<string, NotificationProjectOption>();
  for (const item of items) {
    const name = item.relatedObject.projectName?.trim() || item.relatedObject.name?.trim() || '';
    if (!name) continue;
    const key = name.toLowerCase();
    if (!deduped.has(key)) deduped.set(key, { id: item.projectId, name });
  }
  return [...deduped.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// ── Public API functions ──────────────────────────────────────────────────────

export async function fetchNotifications(
  params: RiaiNotificationsListParams,
  config: NotificationConfig,
): Promise<RiaiNotificationsListResponse> {
  if (useMock(config)) return mockFetchNotifications(params);

  if (params.projectIds?.length) return fetchWithClientProjectFilter(params, config);

  const base = getApiBase(config);
  const requestedPage = params.page ?? 1;
  const requestedPageSize = params.pageSize ?? NOTIFICATIONS_PAGE_SIZE;
  const chunk = await fetchPageFromApi(base, requestedPage, requestedPageSize, params, config);

  return {
    items: chunk.items,
    total: chunk.total,
    pageSize: chunk.pageSize,
    nextPage: chunk.hasMore ? chunk.page + 1 : undefined,
    nextCursor: chunk.hasMore ? `page_${chunk.page + 1}` : undefined,
  };
}

export async function fetchNotificationProjectOptions(
  config: NotificationConfig,
): Promise<NotificationProjectOption[]> {
  if (useMock(config)) return [...MOCK_PROJECT_OPTIONS];

  const base = getApiBase(config);
  const allItems: RiaiNotification[] = [];
  let page = 1;
  let hasMore = true;

  while (hasMore) {
    const url = new URL(`${base}/api/v1/notifications`);
    url.searchParams.set('page', String(page));
    url.searchParams.set('page_size', '100');
    url.searchParams.set('sort', 'newest');

    const res = await shellFetch(url.toString(), config);
    if (!res.ok) throw new Error(`fetchNotificationProjectOptions: ${res.status} ${res.statusText}`);

    const json = await res.json() as { items: Record<string, unknown>[]; has_more: boolean };
    allItems.push(...json.items.map(mapBackendNotification));
    hasMore = Boolean(json.has_more);
    page += 1;
  }

  return buildUniqueProjectOptions(allItems);
}

export async function markNotificationRead(id: string, config: NotificationConfig): Promise<void> {
  if (useMock(config)) {
    const n = MOCK_NOTIFICATIONS.find((x) => x.id === id);
    if (n) n.status = 'read';
    return;
  }
  const res = await shellFetch(`${getApiBase(config)}/api/v1/notifications/${id}/read`, config, { method: 'PATCH' });
  if (!res.ok) throw new Error(`markNotificationRead: ${res.status} ${res.statusText}`);
}

export async function markNotificationUnread(id: string, config: NotificationConfig): Promise<void> {
  if (useMock(config)) {
    const n = MOCK_NOTIFICATIONS.find((x) => x.id === id);
    if (n) n.status = 'unread';
    return;
  }
  const res = await shellFetch(`${getApiBase(config)}/api/v1/notifications/${id}/unread`, config, { method: 'PATCH' });
  if (!res.ok) throw new Error(`markNotificationUnread: ${res.status} ${res.statusText}`);
}

export async function markAllNotificationsRead(config: NotificationConfig): Promise<void> {
  if (useMock(config)) {
    MOCK_NOTIFICATIONS.forEach((n) => { n.status = 'read'; });
    return;
  }
  const res = await shellFetch(`${getApiBase(config)}/api/v1/notifications/mark-all-read`, config, { method: 'POST' });
  if (!res.ok) throw new Error(`markAllNotificationsRead: ${res.status} ${res.statusText}`);
}

export async function fetchUnreadCount(config: NotificationConfig): Promise<number> {
  if (useMock(config)) return MOCK_NOTIFICATIONS.filter((n) => n.status === 'unread').length;

  try {
    const res = await shellFetch(`${getApiBase(config)}/api/v1/notifications/unread-count`, config);
    if (!res.ok) return 0;
    const json = await res.json() as { count: number };
    return json.count ?? 0;
  } catch {
    return 0;
  }
}

export async function hideNotification(id: string, config: NotificationConfig): Promise<void> {
  if (useMock(config)) {
    const idx = MOCK_NOTIFICATIONS.findIndex((x) => x.id === id);
    if (idx !== -1) MOCK_NOTIFICATIONS.splice(idx, 1);
    return;
  }
  const res = await shellFetch(`${getApiBase(config)}/api/v1/notifications/${id}`, config, { method: 'DELETE' });
  if (!res.ok) throw new Error(`hideNotification: ${res.status} ${res.statusText}`);
}

export { hideNotification as deleteNotification };
