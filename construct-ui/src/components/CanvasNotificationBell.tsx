import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
const POLL_INTERVAL_MS = 5_000;

interface NotificationDto {
  id: string;
  title: string;
  description: string;
  type: string;
  priority: string;
  read: boolean;
  created_at: string;
  action_url?: string;
  action_label?: string;
  actor_name?: string;
}

interface NotificationsResponseDto {
  items: NotificationDto[];
  total: number;
}

type RiaiConfig = { VITE_USER_ID?: string };
const w = window as { __RIAI_CONFIG__?: RiaiConfig };

const getUserId = () => w.__RIAI_CONFIG__?.VITE_USER_ID ?? '';

// Fetch the real user ID from the canvas backend once and cache it in
// window.__RIAI_CONFIG__ so the notification service can identify the user.
// Works in offline-mode canvas: the Vite proxy injects CANVAS_DEV_COOKIE
// into /v1 requests, so /v1/auth/me returns the real dev01 identity.
async function resolveUserId(): Promise<void> {
  if (getUserId()) return;
  try {
    const res = await fetch('/v1/auth/me');
    if (!res.ok) return;
    const data = await res.json() as { user?: { sub?: string; id?: string; userId?: string } };
    const uid = data.user?.sub ?? data.user?.id ?? data.user?.userId ?? '';
    console.debug('[NotifBell] /v1/auth/me response:', data, '→ uid:', uid);
    if (uid) {
      w.__RIAI_CONFIG__ = { ...w.__RIAI_CONFIG__, VITE_USER_ID: uid };
    }
  } catch { /* no backend — bell stays silent */ }
}

function notifFetch(path: string, init?: RequestInit): Promise<Response> {
  const uid = getUserId();
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
  if (uid) headers['x-user-id'] = uid;
  return fetch(`/notif-svc${path}`, { ...init, headers });
}

const notificationsApi = {
  list: (): Promise<NotificationsResponseDto> =>
    notifFetch('/api/v1/notifications?page_size=100&sort=newest').then((r) => r.json() as Promise<NotificationsResponseDto>),
  markRead: (id: string): Promise<void> =>
    notifFetch(`/api/v1/notifications/${id}/read`, { method: 'PATCH' }).then(() => undefined),
};

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// Maps notification service paths to CP canvas paths
function resolveCanvasRoute(actionUrl: string): string {
  if (!actionUrl) return '/home/control-plane';
  const approval = actionUrl.match(/^\/approvals\/([^/]+)/);
  if (approval) return `/home/control-plane`; // CP memory router handles deep-link internally
  const policy = actionUrl.match(/^\/policies\/([^/]+)/);
  if (policy) return `/home/control-plane`;
  return '/home/control-plane';
}

const PRIORITY_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  high:   { label: 'High',   color: '#b45309', bg: '#fef3c7' },
  medium: { label: 'Medium', color: '#92400e', bg: '#fde68a' },
  low:    { label: 'Low',    color: '#6b7280', bg: '#f3f4f6' },
};

const TYPE_ICON: Record<string, React.ReactElement> = {
  policy_approval_requested: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="1.8">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  ),
  policy_co_approval_needed: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="1.8">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  policy_approved: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="1.8">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  policy_rejected: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="1.8">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  ),
};

function NotifIcon({ type, unread }: { type: string; unread: boolean }) {
  const icon = TYPE_ICON[type] ?? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="1.8">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      <div style={{
        width: 38, height: 38, borderRadius: 10,
        background: '#f9fafb', border: '1px solid #e5e7eb',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        {icon}
      </div>
      {unread && (
        <span style={{
          position: 'absolute', top: -2, right: -2,
          width: 9, height: 9, borderRadius: '50%',
          background: '#22c55e', border: '2px solid #fff',
        }} />
      )}
    </div>
  );
}

function InlineToast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);

  return createPortal(
    <div style={{
      position: 'fixed', bottom: 24, left: 24, zIndex: 9999,
      display: 'flex', alignItems: 'center', gap: 12,
      background: '#fff', borderRadius: 16,
      boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
      border: '1px solid #e5e7eb',
      padding: '14px 18px', minWidth: 280, maxWidth: 400,
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10,
        background: '#6366f1', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
          <path d="M4 10l4.5 4.5L16 6" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: '#111827' }}>{message}</span>
      <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', padding: 2 }}>
        <svg width="16" height="16" viewBox="0 0 18 18" fill="none">
          <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>,
    document.body,
  );
}

export function CanvasNotificationBell() {
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ message: string; key: string } | null>(null);
  const prevUnreadRef = useRef<number>(-1);
  const panelRef = useRef<HTMLDivElement>(null);

  const visible = notifications.filter((n) => !dismissed.has(n.id));
  const filtered = visible.filter((n) =>
    !search ||
    n.title.toLowerCase().includes(search.toLowerCase()) ||
    n.description.toLowerCase().includes(search.toLowerCase()),
  );
  const unreadCount = visible.filter((n) => !n.read).length;

  function fetchNotifs() {
    notificationsApi
      .list()
      .then((res) => {
        const items = res.items;
        setNotifications(items);
        const newUnread = items.filter((n: NotificationDto) => !n.read).length;
        if (prevUnreadRef.current >= 0 && newUnread > prevUnreadRef.current) {
          const newest = items.find((n: NotificationDto) => !n.read);
          setToast({ message: newest?.title ?? 'New notification', key: String(Date.now()) });
        }
        prevUnreadRef.current = newUnread;
      })
      .catch(() => {});
  }

  useEffect(() => {
    void resolveUserId().then(fetchNotifs);
    const id = setInterval(fetchNotifs, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  async function markRead(id: string) {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    } catch { /* silent */ }
  }

  async function markAllRead() {
    const unread = visible.filter((n) => !n.read);
    await Promise.allSettled(unread.map((n) => notificationsApi.markRead(n.id)));
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }

  function dismiss(id: string) {
    setDismissed((prev) => new Set([...prev, id]));
  }

  function handleItemClick(n: NotificationDto) {
    void markRead(n.id);
    setOpen(false);
    window.location.assign(resolveCanvasRoute(n.action_url ?? ''));
  }

  return (
    <div ref={panelRef} style={{ position: 'relative' }}>
      {/* Bell button — uses canvas-header-action-btn so it matches theme/dark mode */}
      <button
        type="button"
        className="canvas-header-action-btn"
        style={{ position: 'relative' }}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
      >
        <svg viewBox="0 0 24 24" fill="none" width={20} height={20} aria-hidden="true">
          <path
            d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"
            stroke="currentColor"
            strokeWidth="var(--size-header-icon-stroke, 1.75)"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13.73 21a2 2 0 0 1-3.46 0"
            stroke="currentColor"
            strokeWidth="var(--size-header-icon-stroke, 1.75)"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="canvas-header-badge-dot" aria-label={`${unreadCount} unread notifications`} />
        )}
      </button>

      {/* Notification panel */}
      {open && (
        <div style={{
          position: 'absolute', top: 42, right: 0, width: 400,
          background: '#fff', border: '1px solid #e5e7eb',
          borderRadius: 14, boxShadow: '0 12px 32px rgba(0,0,0,0.14)',
          zIndex: 1000, overflow: 'hidden',
        }}>
          {/* Header */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '14px 16px 10px', borderBottom: '1px solid #f3f4f6',
          }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: '#111827', flex: 1 }}>
              Notifications
            </span>
            {unreadCount > 0 && (
              <span style={{
                fontSize: 12, fontWeight: 700, color: '#fff',
                background: '#6366f1', borderRadius: 99, padding: '1px 8px',
              }}>
                {unreadCount}
              </span>
            )}
            {unreadCount > 0 && (
              <button type="button" onClick={() => void markAllRead()} style={{
                fontSize: 12, fontWeight: 500, color: '#6366f1',
                background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px',
              }}>
                Mark all read
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: '#9ca3af', display: 'flex', padding: 2,
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Search */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 16px', borderBottom: '1px solid #f3f4f6',
          }}>
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: 8,
              background: '#f9fafb', border: '1px solid #e5e7eb',
              borderRadius: 8, padding: '6px 10px',
            }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  border: 'none', background: 'none', outline: 'none',
                  fontSize: 13, color: '#374151', width: '100%',
                }}
              />
            </div>
          </div>

          {/* List */}
          <div style={{ maxHeight: 440, overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <p style={{ padding: '28px 16px', fontSize: 13, color: '#9ca3af', textAlign: 'center' }}>
                {search ? 'No results.' : 'No notifications yet.'}
              </p>
            ) : (
              filtered.map((n) => {
                const badge = PRIORITY_BADGE[n.priority] ?? PRIORITY_BADGE.low;
                return (
                  <div
                    key={n.id}
                    onClick={() => handleItemClick(n)}
                    style={{
                      display: 'flex', gap: 12, alignItems: 'flex-start',
                      padding: '13px 16px', borderBottom: '1px solid #f3f4f6',
                      cursor: n.action_url ? 'pointer' : 'default',
                      background: '#fff', transition: 'background 0.12s',
                    }}
                    onMouseEnter={(e) => { if (n.action_url) e.currentTarget.style.background = '#f9fafb'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; }}
                  >
                    <NotifIcon type={n.type} unread={!n.read} />

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 13, fontWeight: n.read ? 500 : 700, color: '#111827', wordBreak: 'break-word' }}>
                          {n.title}
                        </span>
                        <span style={{
                          fontSize: 11, fontWeight: 600,
                          color: badge.color, background: badge.bg,
                          padding: '1px 7px', borderRadius: 99, whiteSpace: 'nowrap',
                        }}>
                          {badge.label}
                        </span>
                      </div>
                      <p style={{ margin: '3px 0 0', fontSize: 12, color: '#6b7280', lineHeight: 1.4 }}>
                        {n.description}
                      </p>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <span style={{ fontSize: 11, color: '#9ca3af' }}>{timeAgo(n.created_at)}</span>
                        {n.actor_name && (
                          <>
                            <span style={{ fontSize: 11, color: '#d1d5db' }}>·</span>
                            <span style={{ fontSize: 11, color: '#9ca3af' }}>{n.actor_name}</span>
                          </>
                        )}
                      </div>
                      {n.action_url && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleItemClick(n); }}
                          style={{
                            marginTop: 6, fontSize: 12, fontWeight: 600,
                            color: '#111827', background: 'none', border: 'none',
                            cursor: 'pointer', padding: 0,
                          }}
                        >
                          {n.action_label ?? 'View'} →
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); dismiss(n.id); }}
                      style={{
                        flexShrink: 0, width: 24, height: 24, borderRadius: 6,
                        border: 'none', background: 'none', cursor: 'pointer',
                        color: '#9ca3af', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      }}
                      title="Dismiss"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {toast && (
        <InlineToast
          key={toast.key}
          message={toast.message}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
