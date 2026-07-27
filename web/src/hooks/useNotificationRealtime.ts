import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/hooks/useAuth';
import { getConfig } from '../config/runtime';
import { useNotificationStore } from '../stores/notificationStore';
import type {
  Notification,
  NotificationExportContext,
  NotificationKeyDetail,
  NotificationPriority,
  NotificationStatus,
  NotificationTaskContext,
  NotificationType,
} from '../types/notifications';

type WsPayload = {
  event?: string;
  data?: Record<string, unknown>;
};

export type NotificationSocketStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

function toPriority(value: unknown): NotificationPriority {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'high') return 'High';
  if (normalized === 'low') return 'Low';
  return 'Medium';
}

function toStatus(value: unknown): NotificationStatus {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  return normalized === 'read' ? 'read' : 'unread';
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
  const projectName = keyDetailValue(keyDetails, 'Project') || fallbackProjectName;
  const journeyId = keyDetailValue(keyDetails, 'Journey ID') || String(raw.journey_id ?? '').trim();
  const phaseId = keyDetailValue(keyDetails, 'Phase ID') || String(raw.phase_id ?? '').trim();
  const phaseName = keyDetailValue(keyDetails, 'Phase') || String(raw.phase_name ?? '').trim();
  const stepId = keyDetailValue(keyDetails, 'Step ID') || String(raw.step_id ?? '').trim();
  const stepName = keyDetailValue(keyDetails, 'Step') || String(raw.step_name ?? '').trim();
  const taskId = keyDetailValue(keyDetails, 'Task ID') || String(raw.task_id ?? '').trim();
  const taskStatus = normalizeTaskStatus(
    keyDetailValue(keyDetails, 'Task status') || String(raw.task_status ?? '')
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
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.ppt')) return 'ppt';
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
  if (notificationType !== 'tool_completed') return undefined;
  const artifactId = String(
    keyDetailValue(keyDetails, 'Artifact') || raw.artifact_id || ''
  ).trim();
  if (!artifactId) return undefined;
  const keyPath = keyDetailValue(keyDetails, 'Key');
  const bucket = keyDetailValue(keyDetails, 'Bucket') || String(raw.bucket ?? '').trim() || undefined;
  return {
    artifactId,
    fileName: keyPath ? keyPath.split('/').pop() || undefined : undefined,
    exportFormat: inferExportFormatFromKey(keyPath),
    bucket: bucket || undefined,
    storageKey: keyPath || undefined,
  };
}

const TEMPLATE_NOTIFICATION_TYPES = new Set([
  'template_submitted',
  'template_approval_requested',
  'template_approved',
  'template_rejected',
  'template_disabled',
]);

function buildTemplateContext(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  type: string,
): { templateId: string; templateName?: string } | undefined {
  if (!TEMPLATE_NOTIFICATION_TYPES.has(type)) return undefined;
  const actionUrlMatch = String(raw.action_url ?? '').match(/\/canvas\/templates\/([a-f0-9-]{36})/);
  const templateId =
    String(raw.entity_id ?? '').trim() ||
    keyDetails.find((d) => d.label.toLowerCase() === 'template id')?.value?.trim() ||
    (actionUrlMatch ? actionUrlMatch[1] : '') ||
    '';
  if (!templateId) return undefined;
  const templateName =
    keyDetails.find((d) => d.label.toLowerCase() === 'template')?.value?.trim() ||
    String(raw.entity_name ?? '').trim() ||
    undefined;
  return { templateId, templateName };
}

function mapRealtimeNotification(raw: Record<string, unknown>): Notification {
  const id = String(raw.id ?? crypto.randomUUID());
  const projectId = String(raw.entity_id ?? raw.project_id ?? id);
  const type = String(raw.type ?? 'mention_or_collaboration') as NotificationType;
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
    raw.project_name ?? raw.entity_name ?? projectNameFromDetails ?? raw.org_name ?? 'Project'
  );
  const taskContext = buildTaskContext(raw, keyDetails, type, projectId, projectDisplayName);
  const exportContext = buildExportContext(raw, keyDetails, type);
  const templateContext = buildTemplateContext(raw, keyDetails, type);

  return {
    id,
    type,
    title: String(raw.title ?? 'Notification'),
    description: String(raw.description ?? ''),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    priority: toPriority(raw.priority),
    status: toStatus(raw.status),
    relatedObject: {
      kind: 'project',
      id: projectId,
      name: projectDisplayName,
      projectName: projectDisplayName,
    },
    actor: String(raw.actor_name ?? ''),
    detailBody: String(raw.detail_body ?? ''),
    keyDetails,
    taskContext,
    exportContext,
    templateContext,
    projectId,
    icon: String(raw.type ?? 'alert'),
    raw,
  };
}

function extractNotificationValue(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  labels: string[],
): string {
  for (const label of labels) {
    const detailValue = keyDetailValue(keyDetails, label);
    if (detailValue) return detailValue;
    const rawKey = label.trim().toLowerCase().replace(/\s+/g, '_');
    const rawValue = String(raw[rawKey] ?? '').trim();
    if (rawValue) return rawValue;
  }
  return '';
}

function normalizeWsUrl(value: string): string {
  const normalized = value.trim();
  if (normalized.startsWith('wss://') || normalized.startsWith('ws://')) {
    return normalized;
  }
  if (normalized.startsWith('https://')) {
    return `wss://${normalized.slice('https://'.length)}`;
  }
  if (normalized.startsWith('http://')) {
    return `ws://${normalized.slice('http://'.length)}`;
  }
  return normalized;
}

function resolveWsUrl(): string {
  const configured = getConfig('VITE_NOTIFICATION_WS_URL').trim();
  if (configured) return normalizeWsUrl(configured);
  const apiBase = getConfig('VITE_NOTIFICATION_API_URL').trim();
  if (apiBase) {
    return `${normalizeWsUrl(apiBase)}/ws/v1/notifications`;
  }
  return 'ws://localhost:8001/ws/v1/notifications';
}

function buildWebSocketUrl(baseUrl: string): URL {
  const wsOrigin = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}`;
  return new URL(baseUrl, wsOrigin);
}

export function useNotificationRealtime() {
  const { isAuthenticated } = useAuth();
  const [status, setStatus] = useState<NotificationSocketStatus>('idle');
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const backfillRef = useRef(false);
  const maxReconnectAttempts = 2;

  const wsUrl = useMemo(() => resolveWsUrl(), []);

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

    const mergeNotification = (incoming: Notification) => {
      useNotificationStore.setState((state) => {
        const incomingProjectName =
          incoming.relatedObject.projectName?.trim() || incoming.relatedObject.name?.trim() || '';
        const projectExists = incomingProjectName
          ? state.projectOptions.some(
              (option) => option.name.toLowerCase() === incomingProjectName.toLowerCase()
            )
          : true;
        const nextProjectOptions = projectExists || !incomingProjectName
          ? state.projectOptions
          : [...state.projectOptions, { id: incoming.projectId, name: incomingProjectName }].sort(
              (a, b) => a.name.localeCompare(b.name)
            );

        const hasLoadedList = state.allItems.length > 0;
        const listSource = hasLoadedList ? state.allItems : state.notifications;
        const exists = listSource.some((notification) => notification.id === incoming.id);

        if (exists) {
          const previous = listSource.find((notification) => notification.id === incoming.id);
          const allItems = hasLoadedList
            ? state.allItems.map((notification) =>
                notification.id === incoming.id ? { ...notification, ...incoming } : notification
              )
            : state.allItems;
          const notifications = hasLoadedList
            ? allItems.slice(0, state.visibleCount)
            : state.notifications.map((notification) =>
                notification.id === incoming.id ? { ...notification, ...incoming } : notification
              );

          return {
            allItems,
            notifications,
            projectOptions: nextProjectOptions,
            unreadCount:
              previous?.status === 'unread' && incoming.status === 'read'
                ? Math.max(0, state.unreadCount - 1)
                : previous?.status === 'read' && incoming.status === 'unread'
                  ? state.unreadCount + 1
                  : state.unreadCount,
          };
        }

        const allItems = hasLoadedList
          ? [incoming, ...state.allItems]
          : state.allItems;
        const notifications = hasLoadedList
          ? allItems.slice(0, state.visibleCount)
          : [incoming, ...state.notifications];
        const nextUnreadCount =
          incoming.status === 'unread' ? state.unreadCount + 1 : state.unreadCount;

        return {
          allItems,
          notifications,
          projectOptions: nextProjectOptions,
          unreadCount: nextUnreadCount,
        };
      });

      if (incoming.type === 'genwizard_step_output_received') {
        const raw = incoming.raw ?? {};
        const chatSessionId = extractNotificationValue(raw, incoming.keyDetails ?? [], [
          'Chat Session ID',
          'Chat ID',
          'Conversation ID',
        ]);
        const journeyId = extractNotificationValue(raw, incoming.keyDetails ?? [], [
          'Journey ID',
        ]);
        const stepId = extractNotificationValue(raw, incoming.keyDetails ?? [], [
          'Step ID',
          'Step',
        ]);

        if (chatSessionId && stepId) {
          window.dispatchEvent(
            new CustomEvent('genwizard-step-output-received', {
              detail: {
                notificationId: incoming.id,
                chatSessionId,
                journeyId: journeyId || undefined,
                stepId,
              },
            }),
          );
        }
      }
    };

    const syncUnreadCountOnConnect = async () => {
      if (backfillRef.current) return;
      backfillRef.current = true;
      try {
        await useNotificationStore.getState().refreshUnreadCount();
      } finally {
        backfillRef.current = false;
      }
    };

    const scheduleReconnect = () => {
      if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
        return;
      }
      reconnectAttemptsRef.current += 1;
      const delay = Math.min(30000, 1000 * 2 ** reconnectAttemptsRef.current);
      clearReconnectTimer();
      reconnectTimerRef.current = setTimeout(connect, delay);
    };

    const connect = async () => {
      clearReconnectTimer();
      closeSocket();

      if (!isAuthenticated) {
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
        syncUnreadCountOnConnect().catch((err) => {
          console.error('Notification unread-count sync failed after socket open', err);
        });
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as WsPayload;
          if (payload.event !== 'new_notification' || !payload.data) {
            return;
          }
          mergeNotification(mapRealtimeNotification(payload.data));
          // Sync unread count with server after merging — keeps bell count accurate
          // (same as runBackfill does on connect, for consistency across the app)
          useNotificationStore.getState().refreshUnreadCount().catch((err) => {
            console.warn('Failed to refresh unread count after new notification', err);
          });
        } catch (err) {
          console.error('Failed to parse notification websocket payload', err);
        }
      };

      ws.onerror = () => {
        setStatus('error');
      };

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
  }, [wsUrl, isAuthenticated]);

  return { status };
}