import { describe, it, expect } from 'vitest';
import {
  mapBackendNotification,
  mapRealtimeNotification,
  buildTaskContext,
  buildExportContext,
  keyDetailValue,
  normalizeTaskStatus,
  inferExportFormatFromKey,
} from '../mapBackendNotification';

// ── keyDetailValue ─────────────────────────────────────────────────────────────

describe('keyDetailValue', () => {
  const kd = [
    { label: 'Project ID', value: 'proj-123' },
    { label: 'Step', value: 'Market Analysis' },
  ];

  it('returns the value for a matching label (case-insensitive)', () => {
    expect(keyDetailValue(kd, 'project id')).toBe('proj-123');
    expect(keyDetailValue(kd, 'Project ID')).toBe('proj-123');
  });

  it('returns empty string when label not found', () => {
    expect(keyDetailValue(kd, 'Missing Label')).toBe('');
  });
});

// ── normalizeTaskStatus ────────────────────────────────────────────────────────

describe('normalizeTaskStatus', () => {
  it.each([
    ['completed', 'completed'],
    ['in_progress', 'in_progress'],
    ['IN PROGRESS', 'in_progress'],
    ['reassigned', 'reassigned'],
    ['cancelled', 'cancelled'],
    ['anything_else', 'pending'],
    ['', 'pending'],
  ])('normalizeTaskStatus(%s) → %s', (input, expected) => {
    expect(normalizeTaskStatus(input)).toBe(expected);
  });
});

// ── inferExportFormatFromKey ──────────────────────────────────────────────────

describe('inferExportFormatFromKey', () => {
  it.each([
    ['exports/report.pptx', 'pptx'],
    ['exports/report.ppt', 'ppt'],
    ['exports/report.pdf', 'pdf'],
    ['exports/report.docx', 'docx'],
    ['exports/report.doc', 'docx'],
    ['exports/report.json', 'json'],
    ['exports/report.csv', undefined],
    ['', undefined],
  ])('inferExportFormatFromKey(%s) → %s', (key, expected) => {
    expect(inferExportFormatFromKey(key)).toBe(expected);
  });
});

// ── buildTaskContext ──────────────────────────────────────────────────────────

describe('buildTaskContext', () => {
  it('returns undefined for non-task type with no context fields', () => {
    const result = buildTaskContext({}, [], 'resource_conflict', '', '');
    expect(result).toBeUndefined();
  });

  it('returns context for task_assigned even without context fields', () => {
    const result = buildTaskContext({}, [], 'task_assigned', 'proj-1', 'My Project');
    expect(result).not.toBeUndefined();
    expect(result?.projectId).toBe('proj-1');
    expect(result?.taskStatus).toBe('pending');
  });

  it('picks up key_details fields over raw fields', () => {
    const kd = [
      { label: 'Project ID', value: 'kd-proj' },
      { label: 'Chat ID', value: 'kd-chat' },
      { label: 'Journey ID', value: 'kd-journey' },
      { label: 'Step ID', value: 'kd-step' },
      { label: 'Task status', value: 'completed' },
    ];
    const raw = { project_id: 'raw-proj', chat_id: 'raw-chat' };
    const result = buildTaskContext(raw, kd, 'human_in_the_loop_review', 'fallback', 'Fallback Project');
    expect(result?.projectId).toBe('kd-proj');
    expect(result?.chatId).toBe('kd-chat');
    expect(result?.journeyId).toBe('kd-journey');
    expect(result?.stepId).toBe('kd-step');
    expect(result?.taskStatus).toBe('completed');
  });

  it('falls back to raw fields when key_details are absent', () => {
    const raw = {
      project_id: 'raw-proj',
      journey_id: 'raw-journey',
      step_id: 'raw-step',
      task_status: 'in_progress',
    };
    const result = buildTaskContext(raw, [], 'step_waiting_for_input', 'fallback', 'Fallback');
    expect(result?.projectId).toBe('raw-proj');
    expect(result?.journeyId).toBe('raw-journey');
    expect(result?.stepId).toBe('raw-step');
    expect(result?.taskStatus).toBe('in_progress');
  });

  it('sets chatId to undefined when empty', () => {
    const result = buildTaskContext({}, [], 'task_assigned', 'p1', 'P');
    expect(result?.chatId).toBeUndefined();
  });
});

// ── buildExportContext ─────────────────────────────────────────────────────────

describe('buildExportContext', () => {
  it('returns undefined for non-tool_completed types', () => {
    expect(buildExportContext({}, [], 'task_assigned')).toBeUndefined();
    expect(buildExportContext({}, [], 'human_in_the_loop_review')).toBeUndefined();
  });

  it('returns undefined for tool_completed with no artifactId', () => {
    expect(buildExportContext({}, [], 'tool_completed')).toBeUndefined();
  });

  it('builds export context from key_details', () => {
    const kd = [
      { label: 'Artifact', value: 'artifact://acme/structured_json/my-report' },
      { label: 'Key', value: 'exports/my-report.pptx' },
      { label: 'Bucket', value: 'my-bucket' },
    ];
    const result = buildExportContext({}, kd, 'tool_completed');
    expect(result?.artifactId).toBe('artifact://acme/structured_json/my-report');
    expect(result?.fileName).toBe('my-report.pptx');
    expect(result?.exportFormat).toBe('pptx');
    expect(result?.bucket).toBe('my-bucket');
    expect(result?.storageKey).toBe('exports/my-report.pptx');
  });

  it('falls back to raw.artifact_id', () => {
    const raw = { artifact_id: 'artifact://tenant/type/name' };
    const result = buildExportContext(raw, [], 'tool_completed');
    expect(result?.artifactId).toBe('artifact://tenant/type/name');
  });
});

// ── mapBackendNotification ────────────────────────────────────────────────────

describe('mapBackendNotification', () => {
  it('maps priority correctly (case-insensitive)', () => {
    expect(mapBackendNotification({ priority: 'high' }).priority).toBe('High');
    expect(mapBackendNotification({ priority: 'low' }).priority).toBe('Low');
    expect(mapBackendNotification({ priority: 'medium' }).priority).toBe('Medium');
    expect(mapBackendNotification({ priority: 'UNKNOWN' }).priority).toBe('Medium');
    expect(mapBackendNotification({}).priority).toBe('Medium');
  });

  it('maps read flag to status', () => {
    expect(mapBackendNotification({ read: true }).status).toBe('read');
    expect(mapBackendNotification({ read: false }).status).toBe('unread');
    expect(mapBackendNotification({}).status).toBe('unread');
  });

  it('resolves projectId from taskContext → raw.project_id → entity_id → id', () => {
    const withTaskContext = mapBackendNotification({
      id: 'n1',
      type: 'task_assigned',
      entity_id: 'entity-1',
      key_details: [{ label: 'Project ID', value: 'kd-proj' }],
    });
    expect(withTaskContext.projectId).toBe('kd-proj');

    const withEntityId = mapBackendNotification({ id: 'n2', entity_id: 'entity-2' });
    expect(withEntityId.projectId).toBe('entity-2');
  });

  it('populates taskContext for task_assigned type', () => {
    const raw = {
      id: 'n-task',
      type: 'task_assigned',
      project_id: 'proj-abc',
      project_name: 'My Project',
    };
    const result = mapBackendNotification(raw);
    expect(result.taskContext).toBeDefined();
    expect(result.taskContext?.projectId).toBe('proj-abc');
  });

  it('populates exportContext for tool_completed type', () => {
    const raw = {
      id: 'n-export',
      type: 'tool_completed',
      key_details: [
        { label: 'Artifact', value: 'artifact://acme/type/my-export' },
        { label: 'Key', value: 'reports/my-export.pdf' },
      ],
    };
    const result = mapBackendNotification(raw);
    expect(result.exportContext).toBeDefined();
    expect(result.exportContext?.exportFormat).toBe('pdf');
  });

  it('sets icon to the notification type string', () => {
    const result = mapBackendNotification({ id: 'x', type: 'delivery_blocker' });
    expect(result.icon).toBe('delivery_blocker');
  });

  it('maps a task_assigned fixture payload end-to-end', () => {
    const raw = {
      id: 'fixture-n6',
      type: 'task_assigned',
      title: "Task Assigned",
      description: "You've been assigned a task.",
      created_at: '2026-06-30T10:00:00.000Z',
      priority: 'medium',
      read: false,
      entity_id: '47620ca7-7aa2-42d8-8e71-af340b0eea84',
      project_name: 'Customer Journey Reinvention',
      key_details: [
        { label: 'Project ID', value: '47620ca7-7aa2-42d8-8e71-af340b0eea84' },
        { label: 'Journey ID', value: '7a51e33c-395a-4b77-ad2e-f25a622d81eb' },
        { label: 'Step ID', value: '97bb1833-0ccf-4557-bb48-70ea7e42e5f7' },
        { label: 'Step', value: 'Reinvention Opportunity Identification' },
        { label: 'Task status', value: 'pending' },
      ],
    };
    const result = mapBackendNotification(raw);
    expect(result.id).toBe('fixture-n6');
    expect(result.type).toBe('task_assigned');
    expect(result.priority).toBe('Medium');
    expect(result.status).toBe('unread');
    expect(result.taskContext?.journeyId).toBe('7a51e33c-395a-4b77-ad2e-f25a622d81eb');
    expect(result.taskContext?.stepId).toBe('97bb1833-0ccf-4557-bb48-70ea7e42e5f7');
    expect(result.taskContext?.stepName).toBe('Reinvention Opportunity Identification');
    expect(result.taskContext?.taskStatus).toBe('pending');
  });
});

// ── mapRealtimeNotification ───────────────────────────────────────────────────

describe('mapRealtimeNotification', () => {
  it('maps a basic WS push payload', () => {
    const raw = {
      id: 'ws-1',
      type: 'human_in_the_loop_review',
      title: 'Task Ready for Review',
      description: 'Review needed.',
      created_at: '2026-06-30T12:00:00.000Z',
      priority: 'high',
      status: 'unread',
      entity_id: 'proj-ws',
    };
    const result = mapRealtimeNotification(raw);
    expect(result.id).toBe('ws-1');
    expect(result.priority).toBe('High');
    expect(result.status).toBe('unread');
    expect(result.projectId).toBe('proj-ws');
  });

  it('generates a UUID when id is missing', () => {
    const result = mapRealtimeNotification({ type: 'resource_conflict' });
    expect(result.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('maps read status from status field', () => {
    expect(mapRealtimeNotification({ status: 'read' }).status).toBe('read');
    expect(mapRealtimeNotification({ status: 'unread' }).status).toBe('unread');
    expect(mapRealtimeNotification({}).status).toBe('unread');
  });
});
