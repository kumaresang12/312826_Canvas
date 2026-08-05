import {
  isCustomAgentIcon,
  resolvedCategory,
  type StudioFormState,
} from '../types/studio';
import type {
  AgentBuildPayload,
  AgentKnowledgeFileMetadata,
  AgentUpdatePayload,
  AgentUserPayload,
  EnterpriseMemoryConfig,
} from './agentBuild';
import type { CreateAgentPayload } from './createAgent';

/** Default model used by web Simple builder Save & Finish build. */
export const STUDIO_BUILD_MODEL = 'bedrock-claude-sonnet-4-5';

function studioIconForApi(form: StudioFormState): string {
  if (isCustomAgentIcon(form.agentIcon)) return 'custom';
  return String(form.agentIcon || 'bot');
}

/** Composite instructions matching web AgentCreation.buildMergedState. */
export function buildCompositeInstructions(form: StudioFormState): string {
  const parts: string[] = [form.systemPrompt.trim()];
  const tone = form.tone.trim();
  const style = form.responseStyle.trim();
  if (tone || style) {
    const lines = ['\n## Response Style'];
    if (tone) lines.push(`- Tone: ${tone}`);
    if (style) lines.push(`- Format: ${style}`);
    parts.push(lines.join('\n'));
  }
  if (form.examples.trim()) {
    parts.push(`\n## Examples\n${form.examples.trim()}`);
  }
  return parts.join('\n');
}

function optionalTone(form: StudioFormState): string | undefined {
  const tone = form.tone.trim();
  return tone || undefined;
}

function optionalStyle(form: StudioFormState): string | undefined {
  const style = form.responseStyle.trim();
  return style || undefined;
}

export function knowledgeFilesMetadata(
  form: StudioFormState,
): AgentKnowledgeFileMetadata[] {
  const collectionId = form.knowledgeCollectionId?.trim() || undefined;
  return form.knowledgeFiles
    .filter((f) => f.status === 'success')
    .map((f) => {
      // EM file id (EM-KF-*) is the ingestion id; fall back to upload_id.
      const ingestionId = (f.file_id || f.upload_id || '').trim();
      if (!ingestionId) return null;
      const fileCollectionId = f.collection_id?.trim() || collectionId;
      return {
        ingestion_id: ingestionId,
        filename: f.name,
        content_type: f.contentType,
        size_bytes: f.size || undefined,
        ...(fileCollectionId ? { collection_id: fileCollectionId } : {}),
      };
    })
    .filter((x): x is AgentKnowledgeFileMetadata => Boolean(x));
}

function agentUsers(form: StudioFormState): AgentUserPayload[] {
  return form.users
    .filter((u) => u.name.trim())
    .map((u, index) => ({
      name: u.name.trim(),
      user_id: u.userId?.trim() || `user-${index + 1}`,
      permission: u.role,
      email: u.email?.trim() || undefined,
    }));
}

function successMetrics(form: StudioFormState): string[] {
  return form.successMetrics.map((m) => m.trim()).filter(Boolean);
}

export function buildCatalogConfig(form: StudioFormState): Record<string, unknown> {
  return {
    version: form.agentSettings.version,
    releaseNotes: form.agentSettings.releaseNotes,
    listingName: form.agentSettings.listingName || form.agentName,
    listingCategory: form.agentSettings.listingCategory,
    shortTagline: form.agentSettings.shortTagline,
    longDescription: form.agentSettings.longDescription,
    tags: form.agentSettings.tags,
    requestTimeout: form.agentSettings.requestTimeout,
    maxSession: form.agentSettings.maxSession,
    accessWho: form.agentSettings.accessWho,
    memoryStrategy: form.agentSettings.memoryStrategy,
    enableTelemetry: form.agentSettings.enableTelemetry,
    businessGoal: form.businessGoal,
    agentPattern: form.agentPattern,
    simpleInstructions: {
      systemPrompt: form.systemPrompt,
      tone: form.tone,
      style: form.responseStyle,
      examples: form.examples,
      responseFormat: form.responseFormat,
    },
    modelExpert: {
      primaryModel: form.intelligenceModel,
      fallbackModel: form.fallbackModel,
      contextWindow: form.contextWindow,
      temperature: form.temperature,
      maxTokens: form.maxTokens,
      similarityThreshold: form.similarityThreshold,
      retryPolicy: form.retryPolicy,
      maxRetryAttempts: form.maxRetryAttempts,
    },
    agentMode: 'simple',
    selectedGuardrailPolicyIds: [...form.selectedGuardrailPolicyIds],
  };
}

export type StudioBuildMapping = {
  buildPayload: AgentBuildPayload;
  updatePayload: AgentUpdatePayload;
  knowledgeMeta: AgentKnowledgeFileMetadata[];
};

/**
 * Map Studio form → POST /v1/agents multipart body (Guardrails Save).
 * Sends filled / auto-populated agent fields (not catalog_config — that is /build only).
 */
export function mapStudioFormToCreatePayload(form: StudioFormState): CreateAgentPayload {
  const description =
    form.agentDescription.trim() ||
    form.businessGoal.trim() ||
    form.agentName.trim();
  const users = agentUsers(form);
  const metrics = successMetrics(form);
  const category = resolvedCategory(form);

  return {
    name: form.agentName.trim(),
    desc: description,
    icon: studioIconForApi(form),
    instruction: buildCompositeInstructions(form),
    instruction_template: form.responseStyle || 'custom',
    protocol: 'a2a',
    model: form.intelligenceModel.trim() || STUDIO_BUILD_MODEL,
    kf_count: 0,
    tools: [],
    domain: category || undefined,
    environment: 'dev',
    business_goal: form.businessGoal.trim() || undefined,
    target_audience: form.targetAudience.trim() || undefined,
    agent_pattern: form.agentPattern,
    agent_users: users.length ? users : undefined,
    success_metrics: metrics.length ? metrics : undefined,
    tone: optionalTone(form),
    style: optionalStyle(form),
  };
}

/** Map Studio form → build + update payloads (web Save & Finish parity). */
export function mapStudioFormToBuildPayload(
  form: StudioFormState,
  emConfig?: Omit<EnterpriseMemoryConfig, 'ingestion_ids'> | null,
): StudioBuildMapping {
  const instructions = buildCompositeInstructions(form);
  const knowledgeMeta = knowledgeFilesMetadata(form);
  const users = agentUsers(form);
  const metrics = successMetrics(form);
  const category = resolvedCategory(form);
  const description =
    form.agentDescription.trim() ||
    form.businessGoal.trim() ||
    form.agentName.trim();
  const icon = studioIconForApi(form);
  const model = form.intelligenceModel.trim() || STUDIO_BUILD_MODEL;

  const agentId = form.agentId.trim() || undefined;
  const collectionId = form.knowledgeCollectionId?.trim() || undefined;

  let em_config: EnterpriseMemoryConfig | undefined;
  if (emConfig && knowledgeMeta.length > 0) {
    em_config = {
      ...emConfig,
      ingestion_ids: knowledgeMeta.map((k) => k.ingestion_id),
      ...(collectionId ? { collection_id: collectionId } : {}),
    };
  }

  const buildPayload: AgentBuildPayload = {
    ...(agentId ? { agent_id: agentId } : {}),
    name: form.agentName.trim(),
    description,
    icon,
    protocol: 'a2a',
    instructions,
    instruction_template: form.responseStyle || 'custom',
    domain: category || undefined,
    environment: 'dev',
    business_goal: form.businessGoal.trim() || undefined,
    target_audience: form.targetAudience.trim() || undefined,
    agent_pattern: form.agentPattern,
    agent_users: users.length ? users : undefined,
    success_metrics: metrics.length ? metrics : undefined,
    tone: optionalTone(form),
    style: optionalStyle(form),
    model: STUDIO_BUILD_MODEL,
    tools: [],
    test_query: 'Hello, what can you help me with?',
    em_config,
    knowledge_files_metadata: knowledgeMeta.length ? knowledgeMeta : undefined,
    catalog_config: buildCatalogConfig(form),
  };

  const updatePayload: AgentUpdatePayload = {
    name: form.agentName.trim(),
    description,
    icon,
    instructions,
    instruction_template: form.responseStyle || 'custom',
    model,
    protocol: 'a2a',
    domain: category || undefined,
    environment: 'dev',
    business_goal: form.businessGoal.trim() || undefined,
    target_audience: form.targetAudience.trim() || undefined,
    agent_pattern: form.agentPattern,
    agent_users: users.length ? users : undefined,
    success_metrics: metrics.length ? metrics : undefined,
    tone: optionalTone(form),
    style: optionalStyle(form),
    knowledge_files: knowledgeMeta.length ? knowledgeMeta : undefined,
    catalog_config: buildCatalogConfig(form),
  };

  return { buildPayload, updatePayload, knowledgeMeta };
}
