import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@riai/canvas-contracts';
import { useNotificationConfig } from '../context/NotificationConfigContext';
import { useRiaiNotificationStore } from '../store/notificationStore';
import { mapRealtimeNotification } from '../api/mapBackendNotification';
import type { RiaiNotification } from '../types/riai-notifications';

type WsPayload = { event?: string; data?: Record<string, unknown> };

export type NotificationSocketStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

function normalizeWsUrl(value: string): string {
  const n = value.trim();
  if (n.startsWith('wss://') || n.startsWith('ws://')) return n;
  if (n.startsWith('https://')) return `wss://${n.slice('https://'.length)}`;
  if (n.startsWith('http://')) return `ws://${n.slice('http://'.length)}`;
  return n;
}

function resolveWsUrl(apiBaseUrl?: string, wsUrl?: string): string {
  if (wsUrl) return normalizeWsUrl(wsUrl);
  if (apiBaseUrl) return `${normalizeWsUrl(apiBaseUrl)}/ws/v1/notifications`;
  return 'ws://localhost:8001/ws/v1/notifications';
}

function buildWebSocketUrl(baseUrl: string): URL {
  const wsOrigin = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
  return new URL(baseUrl, wsOrigin);
}

/**
 * Manages the WebSocket connection for real-time notification push.
 * Reconnects up to 2 times on unexpected closure. Backfills on reconnect.
 *
 * Requires a <NotificationConfigProvider> ancestor.
 */
export function useNotificationRealtime(): { status: NotificationSocketStatus } {
  const config = useNotificationConfig();
  const { isAuthenticated } = useAuth();

  const [status, setStatus] = useState<NotificationSocketStatus>('idle');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const backfillRef = useRef(false);
  const maxReconnectAttempts = 2;

  const wsUrl = useMemo(
    () => resolveWsUrl(config.apiBaseUrl, config.wsUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [config.apiBaseUrl, config.wsUrl],
  );

  useEffect(() => {
    const clearReconnectTimer = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const closeSocket = () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };

    const mergeNotification = (incoming: RiaiNotification) => {
      useRiaiNotificationStore.setState((state) => {
        const incomingProjectName =
          incoming.relatedObject.projectName?.trim() || incoming.relatedObject.name?.trim() || '';
        const projectExists = incomingProjectName
          ? state.projectOptions.some(
              (o) => o.name.toLowerCase() === incomingProjectName.toLowerCase(),
            )
          : true;
        const nextProjectOptions =
          projectExists || !incomingProjectName
            ? state.projectOptions
            : [...state.projectOptions, { id: incoming.projectId, name: incomingProjectName }].sort(
                (a, b) => a.name.localeCompare(b.name),
              );

        const exists = state.notifications.some((n) => n.id === incoming.id);
        if (exists) {
          return {
            notifications: state.notifications.map((n) =>
              n.id === incoming.id ? { ...n, ...incoming } : n,
            ),
            projectOptions: nextProjectOptions,
            unreadCount:
              incoming.status === 'unread'
                ? state.unreadCount
                : Math.max(0, state.notifications.filter((n) => n.status === 'unread').length - 1),
          };
        }

        return {
          notifications: [incoming, ...state.notifications],
          projectOptions: nextProjectOptions,
          unreadCount: incoming.status === 'unread' ? state.unreadCount + 1 : state.unreadCount,
        };
      });
    };

    const runBackfill = async () => {
      if (backfillRef.current) return;
      backfillRef.current = true;
      try {
        await useRiaiNotificationStore.getState().loadNotifications(false);
        await useRiaiNotificationStore.getState().refreshUnreadCount();
      } finally {
        backfillRef.current = false;
      }
    };

    const scheduleReconnect = () => {
      if (reconnectAttemptsRef.current >= maxReconnectAttempts) return;
      reconnectAttemptsRef.current += 1;
      const delay = Math.min(30000, 1000 * 2 ** reconnectAttemptsRef.current);
      clearReconnectTimer();
      reconnectTimerRef.current = setTimeout(connect, delay);
    };

    const connect = () => {
      clearReconnectTimer();
      closeSocket();

      if (!isAuthenticated || config.mock) {
        reconnectAttemptsRef.current = 0;
        setStatus('idle');
        return;
      }

      setStatus('connecting');
      const url = buildWebSocketUrl(wsUrl);
      const ws = new WebSocket(url.toString());
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptsRef.current = 0;
        setStatus('open');
        runBackfill().catch((err) => {
          console.error('Notification backfill failed after socket open', err);
        });
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data as string) as WsPayload;
          if (payload.event !== 'new_notification' || !payload.data) return;
          mergeNotification(mapRealtimeNotification(payload.data));
        } catch (err) {
          console.error('Failed to parse notification websocket payload', err);
        }
      };

      ws.onerror = () => setStatus('error');

      ws.onclose = (event) => {
        setStatus('closed');
        console.warn('Notification websocket closed', {
          code: event.code,
          reason: event.reason,
          wasClean: event.wasClean,
        });
        scheduleReconnect();
      };
    };

    connect();

    const ping = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 30000);

    return () => {
      clearInterval(ping);
      clearReconnectTimer();
      closeSocket();
    };
  }, [wsUrl, isAuthenticated, config.mock]);

  return { status };
}
