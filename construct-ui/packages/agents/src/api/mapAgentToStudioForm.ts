import type { AgentStatusResponse } from './agentBuild';
import {
  AGENT_PATTERN_OPTIONS,
  INITIAL_AGENT_SETTINGS_STATE,
  INITIAL_STUDIO_FORM_STATE,
  STUDIO_AGENT_ICON_OPTIONS,
  STYLE_OPTIONS,
  TONE_OPTIONS,
  USER_ROLE_OPTIONS,
  type AgentPatternValue,
  type StudioAgentIconValue,
  type StudioFormState,
  type StudioStyleValue,
  type StudioToneValue,
  type StudioUserRole,
  type SimpleStep,
  SIMPLE_STEPS,
} from '../types/studio';

export type StudioHydrationResult = {
  form: StudioFormState;
  /** Build phase to mirror web `buildStatusFromAgent`. */
  buildPhase: 'idle' | 'building' | 'failed' | 'ready';
  published: boolean;
  deployUrl: string | null;
  /** Steps marked complete so sidebar navigation works in edit mode. */
  completedSteps: Set<SimpleStep>;
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function pickTone(raw: string | undefined): StudioToneValue {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return '';
  return (TONE_OPTIONS.find((o) => o.value === v)?.value ?? '') as StudioToneValue;
}

function pickStyle(raw: string | undefined): StudioStyleValue {
  const v = (raw || '').trim().toLowerCase();
  if (!v) return '';
  return (STYLE_OPTIONS.find((o) => o.value === v)?.value ?? '') as StudioStyleValue;
}

function pickPattern(raw: string | undefined): AgentPatternValue {
  const v = (raw || '').trim().toLowerCase();
  return (AGENT_PATTERN_OPTIONS.find((o) => o.value === v)?.value ??
    'assistant') as AgentPatternValue;
}

function pickIcon(raw: string | undefined): StudioAgentIconValue {
  const v = (raw || '').trim();
  if (!v) return STUDIO_AGENT_ICON_OPTIONS[0];
  if (v === 'custom' || v.startsWith('custom:')) return 'bot';
  if ((STUDIO_AGENT_ICON_OPTIONS as readonly string[]).includes(v)) {
    return v as StudioAgentIconValue;
  }
  return STUDIO_AGENT_ICON_OPTIONS[0];
}

function pickRole(raw: string | undefined): StudioUserRole {
  const v = (raw || '').trim().toLowerCase();
  return (USER_ROLE_OPTIONS.find((o) => o.value === v)?.value ?? 'editor') as StudioUserRole;
}

export function buildPhaseFromAgentStatus(
  status: string | undefined,
): StudioHydrationResult['buildPhase'] {
  const st = (status || '').toUpperCase();
  if (st === 'PREPARED' || st === 'PUBLISHED') return 'ready';
  if (st === 'FAILED') return 'failed';
  if (st === 'CREATING' || st === 'PREPARING' || st === 'UPDATING') return 'building';
  return 'idle';
}

/** Map GET /v1/agents/{id} → Studio form (web `initialStateFromAgent` parity). */
export function mapAgentToStudioForm(agent: AgentStatusResponse): StudioHydrationResult {
  const cc = asRecord(agent.catalog_config) ?? {};
  const simple = asRecord(cc.simpleInstructions) ?? {};
  const modelExpert = asRecord(cc.modelExpert) ?? {};
  const settings = { ...INITIAL_AGENT_SETTINGS_STATE };

  settings.version = asString(cc.version, settings.version);
  settings.releaseNotes = asString(cc.releaseNotes, settings.releaseNotes);
  settings.listingName = asString(cc.listingName, agent.name || settings.listingName);
  settings.listingCategory = asString(cc.listingCategory, settings.listingCategory);
  settings.shortTagline = asString(cc.shortTagline, settings.shortTagline);
  settings.longDescription = asString(
    cc.longDescription,
    agent.description || settings.longDescription,
  );
  if (Array.isArray(cc.tags)) {
    settings.tags = cc.tags.filter((t): t is string => typeof t === 'string');
  }
  settings.requestTimeout = asNumber(cc.requestTimeout, settings.requestTimeout);
  settings.maxSession = asNumber(cc.maxSession, settings.maxSession);
  settings.accessWho = asString(cc.accessWho, settings.accessWho) as typeof settings.accessWho;
  settings.memoryStrategy = asString(
    cc.memoryStrategy,
    settings.memoryStrategy,
  ) as typeof settings.memoryStrategy;
  settings.enableTelemetry = Boolean(
    cc.enableTelemetry === undefined ? settings.enableTelemetry : cc.enableTelemetry,
  );

  const domain = (agent.domain || '').trim();
  const categoryKnown = Boolean(domain);

  const users =
    agent.agent_users?.length ?
      agent.agent_users.map((u) => ({
        name: u.name?.trim() || '',
        role: pickRole(u.permission),
        userId: u.user_id?.trim() || undefined,
        email: u.email?.trim() || undefined,
      }))
    : [...INITIAL_STUDIO_FORM_STATE.users];

  const metrics =
    agent.success_metrics?.length ?
      agent.success_metrics.map((m) => m.trim()).filter(Boolean)
    : [...INITIAL_STUDIO_FORM_STATE.successMetrics];

  const knowledgeFiles = (agent.knowledge_files ?? [])
    .filter((kf) => (kf.ingestion_id || '').trim())
    .map((kf) => {
      const ingestionId = (kf.ingestion_id || '').trim();
      return {
        id: ingestionId,
        name: kf.filename || `Knowledge file (${ingestionId.slice(0, 8)}…)`,
        size: kf.size_bytes ?? 0,
        status: 'success' as const,
        file_id: ingestionId,
        contentType: kf.content_type,
        collection_id: kf.collection_id,
      };
    });

  const collectionId =
    knowledgeFiles.find((f) => f.collection_id)?.collection_id?.trim() || null;

  const form: StudioFormState = {
    ...INITIAL_STUDIO_FORM_STATE,
    agentId: (agent.agent_id || '').trim(),
    agentName: agent.name?.trim() || '',
    category: categoryKnown ? domain : INITIAL_STUDIO_FORM_STATE.category,
    customCategory: categoryKnown ? '' : domain,
    agentDescription: agent.description?.trim() || '',
    agentIcon: pickIcon(agent.icon),
    users: users.length ? users : INITIAL_STUDIO_FORM_STATE.users,
    businessGoal: (agent.business_goal ?? asString(cc.businessGoal)).trim(),
    targetAudience: (agent.target_audience || '').trim(),
    successMetrics: metrics.length ? metrics : [''],
    agentPattern: pickPattern(agent.agent_pattern ?? asString(cc.agentPattern)),
    systemPrompt:
      asString(simple.systemPrompt) ||
      agent.instructions?.trim() ||
      '',
    tone: pickTone(agent.tone ?? asString(simple.tone)),
    responseStyle: pickStyle(agent.style ?? asString(simple.style)),
    examples: asString(simple.examples),
    responseFormat:
      (asString(simple.responseFormat) as StudioFormState['responseFormat']) ||
      INITIAL_STUDIO_FORM_STATE.responseFormat,
    intelligenceModel:
      asString(modelExpert.primaryModel) ||
      agent.model?.trim() ||
      INITIAL_STUDIO_FORM_STATE.intelligenceModel,
    fallbackModel: asString(
      modelExpert.fallbackModel,
      INITIAL_STUDIO_FORM_STATE.fallbackModel,
    ),
    contextWindow: asNumber(modelExpert.contextWindow, INITIAL_STUDIO_FORM_STATE.contextWindow),
    temperature: asNumber(modelExpert.temperature, INITIAL_STUDIO_FORM_STATE.temperature),
    maxTokens: asNumber(modelExpert.maxTokens, INITIAL_STUDIO_FORM_STATE.maxTokens),
    similarityThreshold: asNumber(
      modelExpert.similarityThreshold,
      INITIAL_STUDIO_FORM_STATE.similarityThreshold,
    ),
    retryPolicy: (asString(modelExpert.retryPolicy) ||
      INITIAL_STUDIO_FORM_STATE.retryPolicy) as StudioFormState['retryPolicy'],
    maxRetryAttempts: asNumber(
      modelExpert.maxRetryAttempts,
      INITIAL_STUDIO_FORM_STATE.maxRetryAttempts,
    ),
    knowledgeFiles,
    knowledgeCollectionId: collectionId,
    selectedGuardrailPolicyIds: Array.isArray(cc.selectedGuardrailPolicyIds)
      ? (cc.selectedGuardrailPolicyIds as unknown[]).filter(
          (id): id is string => typeof id === 'string' && id.trim().length > 0,
        )
      : [],
    agentSettings: settings,
  };

  const buildPhase = buildPhaseFromAgentStatus(agent.status);
  const published = (agent.status || '').toUpperCase() === 'PUBLISHED';

  // Edit mode: unlock sidebar steps so the user can jump around like web.
  const completedSteps = new Set<SimpleStep>(
    SIMPLE_STEPS.filter((s) => s !== 'review'),
  );

  return {
    form,
    buildPhase,
    published,
    deployUrl: agent.deploy_url?.trim() || null,
    completedSteps,
  };
}
