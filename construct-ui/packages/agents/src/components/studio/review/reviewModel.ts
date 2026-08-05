import {
  AGENT_PATTERN_OPTIONS,
  GUARDRAIL_POLICIES,
  RESPONSE_FORMAT_OPTIONS,
  RETRY_POLICY_OPTIONS,
  STYLE_OPTIONS,
  TONE_OPTIONS,
  resolvedCategory,
  type SimpleStep,
  type StudioFormState,
} from '../../../types/studio';

export type ReviewRow = { label: string; value: string };

export type ReviewReadinessItem = {
  id: string;
  message: string;
  detail: string;
  step: SimpleStep;
};

const EMPTY = '—';

function optionLabel<T extends string>(
  options: ReadonlyArray<{ value: T; label: string }>,
  value: T | string,
): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

function dash(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  return trimmed || EMPTY;
}

function namedUsers(state: StudioFormState): string[] {
  return state.users.map((u) => u.name.trim()).filter(Boolean);
}

/** Deployment readiness blockers — Lovable Review & Handoff. */
export function getReviewReadinessItems(state: StudioFormState): ReviewReadinessItem[] {
  const items: ReviewReadinessItem[] = [];

  if (!state.businessGoal.trim()) {
    items.push({
      id: 'purpose.goal',
      message: 'Describe the business goal of this agent.',
      detail: 'Step 1 · purpose.goal · blocks draft',
      step: 'identity',
    });
  }
  if (!state.agentName.trim()) {
    items.push({
      id: 'identity.name',
      message: 'Give the agent a name.',
      detail: 'Step 1 · identity.name · blocks draft',
      step: 'identity',
    });
  }
  if (namedUsers(state).length === 0) {
    items.push({
      id: 'identity.owner',
      message: 'Assign an owner.',
      detail: 'Step 1 · identity.owner · blocks draft',
      step: 'identity',
    });
  }
  if (!state.systemPrompt.trim()) {
    items.push({
      id: 'instructions.systemPrompt',
      message: 'Add a system prompt.',
      detail: 'Step 2 · instructions.systemPrompt · blocks draft',
      step: 'instructions',
    });
  }
  // Guardrails — require at least one selected policy.
  if (state.selectedGuardrailPolicyIds.length === 0) {
    items.push({
      id: 'guardrails.policies',
      message: 'Apply at least one policy.',
      detail: 'Step 7 · guardrails.policies · blocks draft',
      step: 'guardrails',
    });
  }

  return items;
}

export function identityReviewRows(state: StudioFormState): ReviewRow[] {
  const users = namedUsers(state);
  const metrics = state.successMetrics.map((m) => m.trim()).filter(Boolean);
  return [
    { label: 'Name', value: dash(state.agentName) },
    { label: 'Description', value: dash(state.agentDescription) },
    { label: 'Users', value: users.length ? users.join(', ') : EMPTY },
    { label: 'Business goal', value: dash(state.businessGoal) },
    { label: 'Target audience', value: dash(state.targetAudience) },
    { label: 'Success metrics', value: metrics.length ? metrics.join(', ') : EMPTY },
    {
      label: 'Pattern',
      value: optionLabel(AGENT_PATTERN_OPTIONS, state.agentPattern),
    },
    { label: 'Environment', value: 'dev' },
    { label: 'Invocation protocol', value: 'HTTP' },
  ];
}

export function instructionReviewRows(state: StudioFormState): ReviewRow[] {
  const tone = optionLabel(TONE_OPTIONS, state.tone).toLowerCase();
  const styleRaw = optionLabel(STYLE_OPTIONS, state.responseStyle);
  const style = styleRaw.split('(')[0].trim().toLowerCase();
  return [
    { label: 'Tone / Style', value: `${tone} · ${style}` },
    {
      label: 'Output format',
      value: optionLabel(RESPONSE_FORMAT_OPTIONS, state.responseFormat).toLowerCase(),
    },
  ];
}

export function modelReviewRows(state: StudioFormState): ReviewRow[] {
  const retry =
    state.retryPolicy === 'custom'
      ? `Custom (${state.maxRetryAttempts})`
      : optionLabel(RETRY_POLICY_OPTIONS, state.retryPolicy);
  return [
    { label: 'Primary model', value: dash(state.intelligenceModel) },
    { label: 'Fallback model', value: dash(state.fallbackModel) },
    {
      label: 'Context window',
      value: `${state.contextWindow.toLocaleString()} tokens`,
    },
    { label: 'Temperature', value: String(state.temperature) },
    { label: 'Max tokens', value: String(state.maxTokens) },
    { label: 'Similarity Threshold', value: String(state.similarityThreshold) },
    { label: 'Retry policy', value: retry },
  ];
}

export function knowledgeReviewRows(state: StudioFormState): ReviewRow[] {
  const sources = [
    ...state.knowledgeFiles.map((f) => f.name),
    state.knowledgeLink.websiteUrl.trim(),
  ].filter(Boolean);
  const shortMem = state.agentSettings.memoryStrategy !== 'rag';
  const longMem = state.agentSettings.persistAcrossSessions;
  const scope = state.agentSettings.persistAcrossSessions ? 'persistent' : 'session';
  return [
    { label: 'Retrieval', value: 'hybrid' },
    { label: 'Citations', value: 'Always include' },
    { label: 'Freshness window', value: '30 days' },
    { label: 'Sources', value: sources.length ? sources.join(', ') : EMPTY },
    {
      label: 'Memory',
      value: `short=${shortMem} · long=${longMem} · scope=${scope}`,
    },
  ];
}

export function guardrailsReviewRows(state: StudioFormState): ReviewRow[] {
  const roles = [
    ...new Set(
      state.users
        .filter((u) => u.name.trim())
        .map((u) => u.role.toLowerCase()),
    ),
  ];
  const policyTitles = state.selectedGuardrailPolicyIds
    .map((id) => GUARDRAIL_POLICIES.find((p) => p.id === id)?.title ?? id)
    .filter(Boolean);
  return [
    { label: 'Guardrails notes', value: EMPTY },
    {
      label: 'Policies',
      value: policyTitles.length ? policyTitles.join(', ') : EMPTY,
    },
    { label: 'PII handling', value: 'redact' },
    { label: 'Escalation', value: EMPTY },
    { label: 'Approval rules', value: EMPTY },
    { label: 'Allowed roles', value: roles.length ? roles.join(', ') : 'viewer' },
    { label: 'Auth method', value: 'sso' },
  ];
}

export function evaluationReviewRows(): ReviewRow[] {
  return [
    { label: 'Datasets', value: EMPTY },
    { label: 'Evaluators', value: EMPTY },
    { label: 'Acceptance criteria', value: EMPTY },
    { label: 'Run config', value: '50 samples · concurrency 4 · on-save' },
    { label: 'Compare models', value: EMPTY },
    { label: 'Deployment gating', value: 'Blocking criteria gate deploys' },
  ];
}

export function hostingReviewRows(state: StudioFormState): ReviewRow[] {
  const s = state.agentSettings;
  return [
    { label: 'Hosting mode', value: 'Reinvention.AI (managed)' },
    { label: 'Region', value: 'eu-west-1' },
    { label: 'Environment', value: 'dev' },
    { label: 'State store', value: 'redis' },
    { label: 'Concurrency', value: '4' },
    { label: 'Retries / backoff', value: '2 · exponential' },
    { label: 'Fallback pattern', value: 'respond-best-effort' },
    { label: 'Tracing', value: s.enableTelemetry ? 'On' : 'Off' },
    { label: 'Log retention', value: '30 days' },
    {
      label: 'Feedback / cost',
      value: `feedback ${s.enableTelemetry ? 'on' : 'off'} · cost ${s.enableTelemetry ? 'on' : 'off'}`,
    },
  ];
}

export function versioningReviewRows(state: StudioFormState): ReviewRow[] {
  const s = state.agentSettings;
  return [
    { label: 'Version', value: dash(s.version) || '0.1.0' },
    { label: 'Versioning strategy', value: 'semver' },
    {
      label: 'Rollback',
      value: s.versionControlEnabled
        ? 'One-click rollback enabled'
        : 'One-click rollback enabled',
    },
    { label: 'Stage', value: 'draft' },
  ];
}

/** Auto-generated handoff prompt (Lovable compiled system prompt). */
export function buildCompiledSystemPrompt(state: StudioFormState): string {
  const name = state.agentName.trim() || 'Untitled Agent';
  const category = resolvedCategory(state) || 'General';
  const description =
    state.agentDescription.trim() ||
    state.businessGoal.trim() ||
    'No description provided yet.';
  const prompt =
    state.systemPrompt.trim() ||
    `You are ${name}. Assist users clearly, safely, and within the approved guardrails. Prefer enterprise knowledge when available and escalate when unsure.`;

  return [
    `# ${name}`,
    ``,
    `**Category:** ${category}`,
    `**Mode:** Advanced — multi-step orchestration`,
    `**Description:** ${description}`,
    ``,
    `## 1. Persona & Role`,
    ``,
    prompt,
  ].join('\n');
}
