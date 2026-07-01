import type {
  RiaiNotification,
  RiaiNotificationType,
  RiaiNotificationPriority,
  RiaiNotificationStatus,
  NotificationTaskContext,
  NotificationExportContext,
  NotificationKeyDetail,
} from '../types/riai-notifications';

// ── Helpers ───────────────────────────────────────────────────────────────────

export function keyDetailValue(keyDetails: NotificationKeyDetail[], label: string): string {
  const target = label.trim().toLowerCase();
  return keyDetails.find((d) => d.label.trim().toLowerCase() === target)?.value?.trim() ?? '';
}

export function normalizeTaskStatus(value: string): NotificationTaskContext['taskStatus'] {
  const n = value.trim().toLowerCase().replace(/\s+/g, '_');
  if (n === 'completed') return 'completed';
  if (n === 'in_progress') return 'in_progress';
  if (n === 'reassigned') return 'reassigned';
  if (n === 'cancelled') return 'cancelled';
  return 'pending';
}

export function buildTaskContext(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  notificationType: RiaiNotificationType,
  fallbackProjectId: string,
  fallbackProjectName: string,
): NotificationTaskContext | undefined {
  const projectId = String(
    keyDetailValue(keyDetails, 'Project ID') || raw.project_id || fallbackProjectId,
  ).trim();
  const chatId = String(
    keyDetailValue(keyDetails, 'Chat ID') || raw.chat_id || '',
  ).trim();
  const projectName = keyDetailValue(keyDetails, 'Project') || fallbackProjectName;
  const journeyId = keyDetailValue(keyDetails, 'Journey ID') || String(raw.journey_id ?? '').trim();
  const phaseId = keyDetailValue(keyDetails, 'Phase ID') || String(raw.phase_id ?? '').trim();
  const phaseName = keyDetailValue(keyDetails, 'Phase') || String(raw.phase_name ?? '').trim();
  const stepId = keyDetailValue(keyDetails, 'Step ID') || String(raw.step_id ?? '').trim();
  const stepName = keyDetailValue(keyDetails, 'Step') || String(raw.step_name ?? '').trim();
  const taskId = keyDetailValue(keyDetails, 'Task ID') || String(raw.task_id ?? '').trim();
  const taskStatus = normalizeTaskStatus(
    keyDetailValue(keyDetails, 'Task status') || String(raw.task_status ?? ''),
  );

  const hasContext = Boolean(projectId || chatId || journeyId || phaseId || stepId || taskId);
  const isTaskNotification = notificationType === 'task_assigned' || notificationType === 'task_unassigned';
  if (!hasContext && !isTaskNotification) return undefined;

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

export function inferExportFormatFromKey(
  keyValue: string,
): NotificationExportContext['exportFormat'] | undefined {
  const lower = keyValue.trim().toLowerCase();
  if (!lower) return undefined;
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.ppt')) return 'ppt';
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) return 'docx';
  if (lower.endsWith('.json')) return 'json';
  return undefined;
}

export function buildExportContext(
  raw: Record<string, unknown>,
  keyDetails: NotificationKeyDetail[],
  notificationType: RiaiNotificationType,
): NotificationExportContext | undefined {
  if (notificationType !== 'tool_completed') return undefined;

  const artifactId = String(
    keyDetailValue(keyDetails, 'Artifact') || raw.artifact_id || '',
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

// ── Main mapper ───────────────────────────────────────────────────────────────

/** Maps a raw backend notification record to a RiaiNotification. */
export function mapBackendNotification(raw: Record<string, unknown>): RiaiNotification {
  const priority = String(raw.priority ?? 'medium');
  const mappedPriority: RiaiNotificationPriority =
    priority === 'high' ? 'High' : priority === 'low' ? 'Low' : 'Medium';

  const status: RiaiNotificationStatus = raw.read === true ? 'read' : 'unread';

  const id = String(raw.id ?? '');
  const entityId = String(raw.entity_id ?? id);
  const notificationType = (raw.type as RiaiNotificationType) ?? 'mention_or_collaboration';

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
    raw.project_name ?? raw.entity_name ?? projectNameFromDetails ?? raw.org_name ?? '',
  );

  const taskContext = buildTaskContext(raw, keyDetails, notificationType, entityId, projectDisplayName);
  const exportContext = buildExportContext(raw, keyDetails, notificationType);
  const resolvedProjectId =
    taskContext?.projectId?.trim() || String(raw.project_id ?? '').trim() || entityId;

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

/** Maps a raw WebSocket notification push payload to a RiaiNotification. */
export function mapRealtimeNotification(raw: Record<string, unknown>): RiaiNotification {
  const id = String(raw.id ?? crypto.randomUUID());
  const projectId = String(raw.entity_id ?? raw.project_id ?? id);
  const type = String(raw.type ?? 'mention_or_collaboration') as RiaiNotificationType;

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
    raw.project_name ?? raw.entity_name ?? projectNameFromDetails ?? raw.org_name ?? 'Project',
  );

  const priority = String(raw.priority ?? 'medium');
  const mappedPriority: RiaiNotificationPriority =
    priority === 'high' ? 'High' : priority === 'low' ? 'Low' : 'Medium';

  const status: RiaiNotificationStatus =
    String(raw.status ?? '').trim().toLowerCase() === 'read' ? 'read' : 'unread';

  return {
    id,
    type,
    title: String(raw.title ?? 'Notification'),
    description: String(raw.description ?? ''),
    createdAt: String(raw.created_at ?? raw.createdAt ?? new Date().toISOString()),
    priority: mappedPriority,
    status,
    relatedObject: {
      kind: 'project',
      id: projectId,
      name: projectDisplayName,
      projectName: projectDisplayName,
    },
    actor: String(raw.actor_name ?? ''),
    detailBody: String(raw.detail_body ?? ''),
    keyDetails,
    taskContext: buildTaskContext(raw, keyDetails, type, projectId, projectDisplayName),
    exportContext: buildExportContext(raw, keyDetails, type),
    projectId,
    icon: String(raw.type ?? 'alert'),
    raw,
  };
}
