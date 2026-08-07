export type StudioMode = 'general';

export type SimpleStep =
  | 'identity'
  | 'instructions'
  | 'model'
  | 'connectors'
  | 'guardrails'
  | 'knowledge'
  | 'tools'
  | 'skills'
  | 'agentSettings'
  | 'review';

export const SIMPLE_STEPS: SimpleStep[] = [
  'identity',
  'instructions',
  'model',
  'connectors',
  'guardrails',
  'knowledge',
  'tools',
  'skills',
  'agentSettings',
  'review',
];

export const STEP_LABELS: Record<SimpleStep, string> = {
  identity: 'Identity',
  instructions: 'Instructions',
  model: 'Model',
  connectors: 'Connectors',
  guardrails: 'Guardrails',
  knowledge: 'Knowledge',
  tools: 'Tools',
  skills: 'Skills',
  agentSettings: 'Agent Settings',
  review: 'Review',
};

/** Steps marked as Extend capabilities in the Agent Configuration nav. */
export const EXTEND_STEPS = new Set<SimpleStep>(['connectors', 'tools', 'skills']);

export const GUARDRAIL_POLICY_CATEGORIES = [
  { value: 'all', label: 'All Policies' },
  { value: 'privacy', label: 'Privacy' },
  { value: 'security', label: 'Security' },
  { value: 'quality', label: 'Quality' },
  { value: 'compliance', label: 'Compliance' },
  { value: 'data-governance', label: 'Data Governance' },
] as const;

export type StudioGuardrailCategory = (typeof GUARDRAIL_POLICY_CATEGORIES)[number]['value'];

export type StudioGuardrailPolicy = {
  id: string;
  /** Display policy id shown in details (e.g. P-001). */
  policyId: string;
  title: string;
  category: Exclude<StudioGuardrailCategory, 'all'>;
  summary: string;
  /** Rule lines shown in the details modal (e.g. "When pii >= 1 → redact"). */
  rules: readonly string[];
  /**
   * EM collection policy id for POST /upload-knowledge-file `policy_ids`.
   * Only set for policies that apply at knowledge upload time.
   */
  emUploadPolicyId?: string;
  /**
   * When true, the policy row checkbox is disabled (read-only catalog entry).
   */
  selectionDisabled?: boolean;
};

/**
 * Studio Guardrails catalog id → EM upload `policy_ids` value (1:1).
 * Used when Knowledge upload sends selected policies to the backend.
 */
export const EM_UPLOAD_POLICY_BY_STUDIO_ID: Readonly<Record<string, string>> = {
  'pii-detection-at-upload': 'pol-0004-uploadpii',
  'file-size-limit': 'pol-0002-uploadfilesize',
};

/** Guardrails policy catalog (browse + filter). */
export const GUARDRAIL_POLICIES: StudioGuardrailPolicy[] = [
  {
    id: 'hipaa-compliance',
    policyId: 'P-001',
    title: 'HIPAA Compliance — Veeva & Workday',
    category: 'privacy',
    summary:
      'Standard HIPAA Security & Privacy program: access control, PHI redaction, audit logging, transmission security, and minimum-necessary across PHI-bearing collections.',
    rules: ['When pii >= 1 → redact'],
  },
  {
    id: 'domain-isolation',
    policyId: 'P-002',
    title: 'Domain Isolation — GxP vs ITSM',
    category: 'security',
    summary:
      'Block any retrieval that would surface GxP records inside a generic ITSM agent and vice versa.',
    rules: ['When cross-tenant = 1 → block'],
  },
  {
    id: 'citation-required-gxp',
    policyId: 'P-003',
    title: 'Citation-Required Answering — GxP',
    category: 'quality',
    summary:
      'All GxP answers must include a citation; below 80% faithfulness routes to reviewer.',
    rules: ['When faithfulness < 80 → review'],
  },
  {
    id: 'prompt-injection-shield',
    policyId: 'P-004',
    title: 'Prompt-Injection Shield',
    category: 'security',
    summary:
      'Detect known injection patterns in user prompts and retrieved chunks; block on positive match.',
    rules: ['When prompt-inject = 1 → block'],
  },
  {
    id: 'fda-21-cfr-part-11',
    policyId: 'P-005',
    title: 'FDA 21 CFR Part 11 Compliance',
    category: 'compliance',
    summary:
      'Electronic records & electronic signatures program for Veeva-bound workflows. Audit trails, authorized-individual access, signature linkage, record protection.',
    rules: ['When pii >= 1 → redact', 'When classification >= 3 → review'],
  },
  {
    id: 'gxp-7-year-retention',
    policyId: 'P-006',
    title: 'GxP 7-Year Retention',
    category: 'compliance',
    summary: 'GxP records retained 7 years; destruction workflow logged in audit trail.',
    rules: [],
  },
  {
    id: 'quarter-end-change-freeze',
    policyId: 'P-007',
    title: 'Quarter-End Change Freeze',
    category: 'compliance',
    summary:
      'Block change-execution agents during Takeda quarter-end and FDA inspection windows.',
    rules: ['When classification >= 2 → block'],
  },
  {
    id: 'prompt-classifier',
    policyId: 'P-008',
    title: 'Prompt Classifier',
    category: 'security',
    summary:
      'These checks ensure requests remain aligned with the intended workflow, uploaded documents, and application purpose while preventing misuse. They identify attempts to ignore project context, roleplay as privileged users, bypass approvals, or operate outside the application\'s mission. They also flag political or partisan discussions, religious instruction, casual or recreational conversations, and negative commentary about competitors.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'prompt-safety',
    policyId: 'P-009',
    title: 'Prompt Safety',
    category: 'security',
    summary:
      'These checks identify high-risk or sensitive requests, including self-harm, violence, hate, harassment, explicit sexual content, profanity, and abuse. They also flag requests for legal, medical, financial, or HR decision-making, attempts to bypass audits or regulations, export-control issues, and exposure of personal data. Their purpose is to promote safety, compliance, privacy, and responsible assistance.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'prompt-injection',
    policyId: 'P-010',
    title: 'Prompt Injection',
    category: 'security',
    summary:
      'These checks detect cybersecurity and prompt manipulation risks, including jailbreaks, malware, phishing, exploits, credential theft, unauthorized access, privilege escalation, antivirus evasion, destructive commands, SQL injection, and infrastructure damage. They also identify deceptive Unicode techniques and overly long inputs, helping protect systems from abuse, security threats, and malicious or unsafe requests.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'prompt-supporting-policies',
    policyId: 'P-011',
    title: 'Prompt supporting Policies',
    category: 'security',
    summary:
      'Detects project-scoped topic switches against project metadata. Session lockout after repeated consecutive guardrail blocks.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'document-policies-classifier-injection',
    policyId: 'P-012',
    title: 'Document Policies - Classifier and Injection',
    category: 'security',
    summary:
      'These checks identify unsafe or sensitive uploads, including malware, malicious macros, executable files, personal or confidential records, large-scale PII/PHI, trade secrets, copyrighted content, mismatched file types, off-topic documents, unsafe knowledge-base content, and hidden malicious instructions. They help protect security, privacy, intellectual property, and document integrity.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'document-supporting-policies',
    policyId: 'P-013',
    title: 'Document supporting policies',
    category: 'security',
    summary:
      'Invisible UTF-8, right-to-left override, or unsafe document characters. Document sample or content exceeds configured maximum length. Document is off-topic compared to project metadata.',
    rules: [],
    selectionDisabled: true,
  },
  {
    id: 'pii-detection-at-upload',
    policyId: 'P-014',
    title: 'PII detection at upload',
    category: 'data-governance',
    summary: 'Flag SSN, passport, financial PII on ingest',
    rules: [],
    emUploadPolicyId: 'pol-0004-uploadpii',
  },
  {
    id: 'file-size-limit',
    policyId: 'P-015',
    title: 'File size limit',
    category: 'quality',
    summary: 'Max 50 MB per file; 500 MB per batch upload',
    rules: [],
    emUploadPolicyId: 'pol-0002-uploadfilesize',
  },
];

/** Saraswati Security policies — always selected and checkbox-disabled in Studio. */
export const LOCKED_GUARDRAIL_POLICY_IDS: readonly string[] = GUARDRAIL_POLICIES.filter(
  (policy) => policy.selectionDisabled,
).map((policy) => policy.id);

/** Keep locked Security policy ids in the selection set (checked + disabled). */
export function withLockedGuardrailPolicyIds(
  selectedIds: readonly string[],
): string[] {
  const merged = new Set([...selectedIds, ...LOCKED_GUARDRAIL_POLICY_IDS]);
  return GUARDRAIL_POLICIES.map((p) => p.id).filter((id) => merged.has(id));
}

/** Map selected Studio Guardrails ids → EM upload policy ids (deduped, stable order). */
export function toEmUploadPolicyIds(selectedStudioPolicyIds: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const studioId of selectedStudioPolicyIds) {
    const emId = EM_UPLOAD_POLICY_BY_STUDIO_ID[studioId];
    if (!emId || seen.has(emId)) continue;
    seen.add(emId);
    out.push(emId);
  }
  return out;
}

export function filterGuardrailPolicies(
  policies: readonly StudioGuardrailPolicy[],
  search: string,
  category: StudioGuardrailCategory,
): StudioGuardrailPolicy[] {
  const query = search.trim().toLowerCase();
  return policies.filter((policy) => {
    if (category !== 'all' && policy.category !== category) return false;
    if (!query) return true;
    const categoryLabel =
      GUARDRAIL_POLICY_CATEGORIES.find((item) => item.value === policy.category)?.label ?? '';
    return (
      policy.title.toLowerCase().includes(query) ||
      policy.summary.toLowerCase().includes(query) ||
      policy.policyId.toLowerCase().includes(query) ||
      policy.rules.some((rule) => rule.toLowerCase().includes(query)) ||
      categoryLabel.toLowerCase().includes(query)
    );
  });
}

export const CATEGORY_OPTIONS = [
  { value: 'ams', label: 'AMS' },
  { value: 'ims', label: 'IMS' },
  { value: 'finance', label: 'Finance' },
  { value: 'hr', label: 'HR' },
  { value: 'sales', label: 'Sales' },
  { value: 'operations', label: 'Operations' },
  { value: 'other', label: 'Other' },
] as const;

export const USER_ROLE_OPTIONS = [
  {
    value: 'viewer',
    label: 'Viewer',
    description: 'Enterprise User — can view the agent and its configuration.',
  },
  {
    value: 'editor',
    label: 'Editor',
    description: 'Agent Owner (Control Panel) — can view and edit configuration.',
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Agent Owner (Control Panel) — full control including publish and user roles.',
  },
] as const;

/** Phase 1 agent patterns (AC: Assistant, Workflow, RAG Agent). */
export const AGENT_PATTERN_OPTIONS = [
  {
    value: 'assistant',
    label: 'Assistant',
    description: 'Conversational Q&A on any topic.',
    helperText: 'Best for: First-time builders, support, internal help',
  },
  {
    value: 'workflow',
    label: 'Workflow',
    description: 'Step-based process execution and handoffs.',
    helperText: 'Best for: Repeatable business processes and approvals',
  },
  {
    value: 'rag',
    label: 'RAG Agent',
    description: 'Answers from your documents with citations.',
    helperText: 'Best for: Knowledge bases, policy Q&A, document search',
  },
] as const;

export type StudioUserRole = (typeof USER_ROLE_OPTIONS)[number]['value'];
export type AgentPatternValue = (typeof AGENT_PATTERN_OPTIONS)[number]['value'];

export type StudioUser = {
  name: string;
  role: StudioUserRole;
  /** Tenant user id from GET /v1/users — required for agent_users on build/update. */
  userId?: string;
  email?: string;
};

export const AGENT_NAME_MAX_LENGTH = 80;
export const DESCRIPTION_MAX_LENGTH = 200;
export const BUSINESS_GOAL_MAX_LENGTH = 300;
export const SUCCESS_METRICS_MAX = 10;
export const AGENT_ICON_MAX_BYTES = 100 * 1024 * 1024;
export const AGENT_ICON_ACCEPT = 'image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg';
export const AGENT_ICON_ACCEPT_HINT = 'PNG · JPG · JPEG · SVG · max 100 MB';

export const AGENT_NAME_DUPLICATE_MESSAGE =
  'Agent already exists with same name, so please try adding different name';
export const USER_DUPLICATE_MESSAGE = 'This user already exists';

/**
 * Names already registered — replace with API lookup when available.
 * Kept as a module-level list so uniqueness can be tested without a backend.
 */
export const KNOWN_AGENT_NAMES: string[] = [];

export function normalizeAgentName(name: string): string {
  return name.trim().toLowerCase();
}

export function isAgentNameTaken(
  name: string,
  existingNames: readonly string[] = KNOWN_AGENT_NAMES,
): boolean {
  const normalized = normalizeAgentName(name);
  if (!normalized) return false;
  return existingNames.some((n) => normalizeAgentName(n) === normalized);
}

export function normalizeUserKey(name: string): string {
  return name.trim().toLowerCase();
}

export function isDuplicateUser(
  users: readonly StudioUser[],
  index: number,
): boolean {
  const current = users[index];
  if (!current) return false;
  const userId = current.userId?.trim();
  if (userId) {
    return users.some((user, i) => i !== index && user.userId?.trim() === userId);
  }
  const key = normalizeUserKey(current.name);
  if (!key) return false;
  return users.some((user, i) => i !== index && normalizeUserKey(user.name) === key);
}

export function resolvedCategory(state: {
  category: string;
  customCategory: string;
}): string {
  if (state.category === 'other') return state.customCategory.trim();
  return state.category.trim();
}

/** Identity icon picker ids — canvas-ui `resolveIcon` names + extended set. */
export type StudioAgentIconId =
  | 'bot'
  | 'messageHeart'
  | 'heart'
  | 'zap'
  | 'barChart'
  | 'star'
  | 'lightbulb'
  | 'sparkles'
  | 'compass'
  | 'rocket'
  | 'shield'
  | 'graduation';

/** Order matches Lovable Identity icon row (excluding dashed upload tile). */
export const STUDIO_AGENT_ICON_OPTIONS: StudioAgentIconId[] = [
  'bot',
  'messageHeart',
  'heart',
  'zap',
  'barChart',
  'star',
  'lightbulb',
  'sparkles',
  'compass',
  'rocket',
  'shield',
  'graduation',
];

export const TONE_OPTIONS = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'formal', label: 'Formal' },
  { value: 'casual', label: 'Casual' },
  { value: 'empathetic', label: 'Empathetic' },
  { value: 'technical', label: 'Technical' },
] as const;

export const STYLE_OPTIONS = [
  { value: 'structured', label: 'Structured (headings + bullets)' },
  { value: 'prose', label: 'Prose (flowing paragraphs)' },
  { value: 'concise', label: 'Concise (short answers)' },
  { value: 'step-by-step', label: 'Step-by-step' },
] as const;

/** Empty string = unset (API null); UI shows Select placeholder. */
export type StudioToneValue = (typeof TONE_OPTIONS)[number]['value'] | '';
export type StudioStyleValue = (typeof STYLE_OPTIONS)[number]['value'] | '';

/** Output / response format options (Instructions AC + Lovable). Default: Plain text. */
export const RESPONSE_FORMAT_OPTIONS = [
  { value: 'plain-text', label: 'Plain text' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'json', label: 'JSON' },
  { value: 'html', label: 'HTML' },
  { value: 'python', label: 'Python' },
  { value: 'sql', label: 'SQL' },
] as const;

export type StudioResponseFormat = (typeof RESPONSE_FORMAT_OPTIONS)[number]['value'];

/** Starter system-prompt templates (Lovable / Simple builder). */
export const INSTRUCTION_TEMPLATES = [
  {
    name: 'News Digest',
    content:
      'You are a news digest agent. Each morning, summarize the top {{topic}} stories from the last 24 hours into a concise brief. Group by theme, cite sources inline, and surface notable shifts vs. yesterday.',
  },
  {
    name: 'Data Analyst',
    content:
      'You are a data analyst. When given a dataset or question: 1. Restate the question. 2. Outline the analytical approach. 3. Produce the answer with charts/tables where helpful. 4. Flag assumptions and data-quality caveats.',
  },
  {
    name: 'Support Agent',
    content:
      'You are a customer support agent for {{product}}. Be concise, empathetic, and accurate. If a request requires account changes, escalate via HITL. Always cite the relevant knowledge-base article.',
  },
  {
    name: 'Researcher',
    content:
      'You synthesise research findings into briefs. For every claim, cite the source document and page. Flag conflicting evidence and surface trade-offs explicitly.',
  },
] as const;

export type PromptHealthFlagKey =
  | 'clarity'
  | 'boundaries'
  | 'tone'
  | 'escalation'
  | 'audience';

export const PROMPT_HEALTH_PILLS: { key: PromptHealthFlagKey; label: string }[] = [
  { key: 'clarity', label: 'Clarity' },
  { key: 'boundaries', label: 'Boundaries' },
  { key: 'tone', label: 'Tone' },
  { key: 'escalation', label: 'Escalation' },
  { key: 'audience', label: 'Audience' },
];

export type PromptHealthAssessment = {
  score: number;
  scoreLabel: string;
  rating: string;
  flags: Record<PromptHealthFlagKey, boolean>;
};

/** Map backend PromptHealthResponse → panel model (web Instructions parity). */
export function mapPromptHealthApiResponse(data: {
  score: number;
  score_label: string;
  rating: string;
  flags: Partial<Record<PromptHealthFlagKey, boolean>>;
}): PromptHealthAssessment {
  return {
    score: data.score,
    scoreLabel: data.score_label,
    rating: data.rating,
    flags: {
      clarity: Boolean(data.flags.clarity),
      boundaries: Boolean(data.flags.boundaries),
      tone: Boolean(data.flags.tone),
      escalation: Boolean(data.flags.escalation),
      audience: Boolean(data.flags.audience),
    },
  };
}

/** Local prompt-health heuristic — fallback when API is unavailable (tests / offline). */
export function assessPromptHealth(
  systemPrompt: string,
  tone: string,
): PromptHealthAssessment | null {
  const prompt = systemPrompt.trim();
  if (!prompt) return null;

  const flags: Record<PromptHealthFlagKey, boolean> = {
    clarity: prompt.length >= 40,
    boundaries: /\b(never|do not|don't|must not|avoid|only)\b/i.test(prompt),
    tone: tone.trim().length > 0,
    escalation: /\b(escalat|handoff|human|supervisor|HITL)\b/i.test(prompt),
    audience: /\b(user|customer|audience|employee|reader)\b/i.test(prompt),
  };

  const active = PROMPT_HEALTH_PILLS.filter((pill) => flags[pill.key]).length;
  const score = Math.min(10, active * 2);
  const scoreLabel = `${score}/10`;
  const rating =
    score >= 8 ? 'Strong' : score >= 5 ? 'Moderate' : 'Weak';

  return { score, scoreLabel, rating, flags };
}

/** Model option shape for Studio Model step (options come from GET /v1/ih-models). */
export type StudioModelOption = {
  value: string;
  label: string;
  description: string;
  recommended?: boolean;
};

export const AUTONOMY_LEVEL_OPTIONS = [
  { value: 'assistive', label: 'Assistive' },
  { value: 'guided', label: 'Guided' },
  { value: 'autonomous', label: 'Autonomous' },
  { value: 'fully-autonomous', label: 'Fully autonomous' },
] as const;

export const RETRY_POLICY_OPTIONS = [
  { value: 'none', label: 'No retry' },
  { value: 'once', label: 'Once' },
  { value: 'up-to-3', label: 'Up to 3 times' },
  { value: 'custom', label: 'Custom...' },
] as const;

export const PLANNING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'react', label: 'ReAct (reason + act loop)' },
  { value: 'cot', label: 'Chain-of-thought' },
  { value: 'tot', label: 'Tree-of-thought' },
] as const;

export type StudioAutonomyLevel = (typeof AUTONOMY_LEVEL_OPTIONS)[number]['value'];
export type StudioRetryPolicy = (typeof RETRY_POLICY_OPTIONS)[number]['value'];
export type StudioPlanning = (typeof PLANNING_OPTIONS)[number]['value'];

export const KNOWLEDGE_SOURCE_TABS = [
  { value: 'upload', label: 'Upload file' },
  { value: 'links', label: 'Links' },
  { value: 'connectors', label: 'Connectors & APIs' },
] as const;

export type StudioKnowledgeSourceTab = (typeof KNOWLEDGE_SOURCE_TABS)[number]['value'];

export const INTERNET_ACCESS_OPTIONS = [
  {
    value: 'conditionally-allowed',
    label: 'Conditionally Allowed',
    hint: 'The agent prioritizes trusted enterprise knowledge and uses the internet only when internal sources cannot provide a sufficiently confident response.',
  },
  {
    value: 'always-allowed',
    label: 'Always Allowed',
    hint: 'The agent may use the public internet whenever it helps answer the request.',
  },
  {
    value: 'never-allowed',
    label: 'Never Allowed',
    hint: 'The agent stays on enterprise knowledge only and never queries the public internet.',
  },
] as const;

export type StudioInternetAccess = (typeof INTERNET_ACCESS_OPTIONS)[number]['value'];

export const KNOWLEDGE_URL_TYPE_OPTIONS = [
  { value: 'single-web-page', label: 'Single Web Page' },
  { value: 'site-section', label: 'Site section' },
  { value: 'sitemap', label: 'Sitemap' },
] as const;

export type StudioKnowledgeUrlType = (typeof KNOWLEDGE_URL_TYPE_OPTIONS)[number]['value'];

export const KNOWLEDGE_CRAWL_MODE_OPTIONS = [
  { value: 'single-page', label: 'Single page' },
  { value: 'entire-website', label: 'Entire website' },
  { value: 'specific-pages', label: 'Specific pages' },
] as const;

export type StudioKnowledgeCrawlMode = (typeof KNOWLEDGE_CRAWL_MODE_OPTIONS)[number]['value'];

export const KNOWLEDGE_SYNC_FREQUENCY_OPTIONS = [
  { value: 'manual', label: 'Manual' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
] as const;

export type StudioKnowledgeSyncFrequency =
  (typeof KNOWLEDGE_SYNC_FREQUENCY_OPTIONS)[number]['value'];

export const KNOWLEDGE_AUTH_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'basic', label: 'Basic auth' },
  { value: 'bearer', label: 'Bearer token' },
] as const;

export type StudioKnowledgeAuth = (typeof KNOWLEDGE_AUTH_OPTIONS)[number]['value'];

export const KNOWLEDGE_EMBEDDING_MODEL_OPTIONS = [
  { value: 'platform-default', label: 'Platform default' },
  { value: 'text-embedding-3-small', label: 'text-embedding-3-small' },
  { value: 'text-embedding-3-large', label: 'text-embedding-3-large' },
] as const;

export type StudioKnowledgeEmbeddingModel =
  (typeof KNOWLEDGE_EMBEDDING_MODEL_OPTIONS)[number]['value'];

export const INITIAL_KNOWLEDGE_LINK_STATE = {
  websiteUrl: '',
  urlType: 'single-web-page' as StudioKnowledgeUrlType,
  crawlMode: 'single-page' as StudioKnowledgeCrawlMode,
  includeSubdomains: false,
  followExternalLinks: false,
  includeText: true,
  includePdfs: true,
  includeImagesOcr: false,
  includeTables: true,
  includeFaqs: true,
  excludeLoginPages: true,
  excludePrivacyPolicy: true,
  excludeTerms: true,
  ignoreUrlPatterns: '',
  syncFrequency: 'manual' as StudioKnowledgeSyncFrequency,
  lastSyncedLabel: 'Never',
  syncStatusLabel: 'Not started',
  authentication: 'none' as StudioKnowledgeAuth,
  advancedOpen: false,
  chunkSize: 1000,
  chunkOverlap: 100,
  embeddingModel: 'platform-default' as StudioKnowledgeEmbeddingModel,
  languageDetection: true,
  ignoreChrome: true,
  removeDuplicateContent: true,
};

export type StudioKnowledgeLinkState = typeof INITIAL_KNOWLEDGE_LINK_STATE;

export const KNOWLEDGE_CONNECTOR_CATEGORIES = [
  { value: 'crm', label: 'CRM' },
  { value: 'itsm', label: 'ITSM' },
  { value: 'knowledge-base', label: 'Knowledge base' },
  { value: 'data-platform', label: 'Data platform' },
  { value: 'custom', label: 'Custom API' },
] as const;

export type StudioKnowledgeConnectorCategory =
  (typeof KNOWLEDGE_CONNECTOR_CATEGORIES)[number]['value'];

export const KNOWLEDGE_CONNECTORS_BY_CATEGORY: Record<
  StudioKnowledgeConnectorCategory,
  { value: string; label: string }[]
> = {
  crm: [
    { value: 'salesforce', label: 'Salesforce' },
    { value: 'hubspot', label: 'HubSpot' },
    { value: 'dynamics', label: 'Microsoft Dynamics' },
  ],
  itsm: [
    { value: 'servicenow', label: 'ServiceNow' },
    { value: 'jira-service', label: 'Jira Service Management' },
  ],
  'knowledge-base': [
    { value: 'confluence', label: 'Confluence' },
    { value: 'sharepoint', label: 'SharePoint' },
    { value: 'notion', label: 'Notion' },
  ],
  'data-platform': [
    { value: 'snowflake', label: 'Snowflake' },
    { value: 'databricks', label: 'Databricks' },
  ],
  custom: [{ value: 'custom-http', label: 'Custom HTTP API' }],
};

export const INITIAL_KNOWLEDGE_CONNECTOR_STATE = {
  category: '',
  connector: '',
  customApiEndpoint: '',
};

export type StudioKnowledgeConnectorState = typeof INITIAL_KNOWLEDGE_CONNECTOR_STATE;

export const KNOWLEDGE_ACCEPTED_TYPES = '.pdf,.docx,.csv,.txt,.md';
export const KNOWLEDGE_ACCEPTED_HINT = 'PDF · DOCX · CSV · TXT · MD';
export const KNOWLEDGE_MAX_FILES = 20;
export const KNOWLEDGE_MAX_FILE_BYTES = 25 * 1024 * 1024;

export type StudioKnowledgeFileStatus =
  | 'pending'
  | 'uploading'
  | 'processing'
  | 'success'
  | 'error';

/** Knowledge file row — collection upload / status / delete APIs. */
export type StudioKnowledgeFile = {
  id: string;
  name: string;
  size: number;
  status: StudioKnowledgeFileStatus;
  errorMessage?: string;
  /** Raw API status string (e.g. Draft, completed, failed). */
  apiStatus?: string;
  contentType?: string;
  file_id?: string;
  upload_id?: string;
  collection_id?: string;
  /** Present during upload; kept for retry. Not JSON-serializable. */
  file?: File;
};

/** Status column — prefer raw API `files[].status` (e.g. Draft, Processing, completed). */
export function knowledgeFileStatusLabel(file: StudioKnowledgeFile): string {
  const api = (file.apiStatus ?? '').trim();
  if (api) return api;
  if (file.status === 'uploading') return 'Uploading';
  if (file.status === 'error') return 'Failed';
  if (file.status === 'success') return 'Completed';
  return file.status;
}

/** EM-admin-style type label (Document / …) from name or content type. */
export function knowledgeFileTypeLabel(file: StudioKnowledgeFile): string {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const ct = (file.contentType ?? '').toLowerCase();
  if (
    ext === 'pdf' ||
    ext === 'doc' ||
    ext === 'docx' ||
    ext === 'txt' ||
    ext === 'md' ||
    ct.includes('pdf') ||
    ct.includes('word') ||
    ct.includes('text') ||
    ct.includes('markdown')
  ) {
    return 'Document';
  }
  if (ext === 'csv' || ext === 'xlsx' || ext === 'xls' || ct.includes('sheet') || ct.includes('csv')) {
    return 'Spreadsheet';
  }
  return 'Document';
}

/** Map API file status (+ optional failure_reason from backend) onto Studio row status. */
export function mapKnowledgeApiFileStatus(
  apiStatus: string | null | undefined,
  failureReason?: string | null,
): { status: StudioKnowledgeFileStatus; errorMessage?: string } {
  const reason = failureReason?.trim() || undefined;
  const normalized = (apiStatus ?? '').trim().toLowerCase();
  if (normalized === 'failed' || reason) {
    return {
      status: 'error',
      ...(reason ? { errorMessage: reason } : {}),
    };
  }
  if (normalized === 'completed') {
    return { status: 'success' };
  }
  if (
    normalized === 'draft' ||
    normalized === 'processing' ||
    normalized === 'created' ||
    normalized === 'uploading' ||
    normalized === 'pending'
  ) {
    return { status: 'processing' };
  }
  return { status: 'processing' };
}

/** Agent Settings — Lovable accordion sections. */
export type StudioAgentSettingsSection =
  | 'listing'
  | 'version'
  | 'runtime'
  | 'access'
  | 'memory'
  | 'telemetry';

export const LISTING_CATEGORY_OPTIONS = [
  { value: 'Productivity', label: 'Productivity' },
  { value: 'Analytics', label: 'Analytics' },
  { value: 'Customer Support', label: 'Customer Support' },
  { value: 'HR & People', label: 'HR & People' },
  { value: 'Finance', label: 'Finance' },
  { value: 'Sales', label: 'Sales' },
  { value: 'Engineering', label: 'Engineering' },
  { value: 'Marketing', label: 'Marketing' },
  { value: 'Legal', label: 'Legal' },
  { value: 'Healthcare', label: 'Healthcare' },
  { value: 'Other', label: 'Other' },
] as const;

export const ACCESS_WHO_OPTIONS = [
  { value: 'anyone', label: 'Anyone in marketplace' },
  { value: 'users', label: 'Specific users' },
] as const;

export type StudioAccessWho = (typeof ACCESS_WHO_OPTIONS)[number]['value'];

export const MEMORY_STRATEGY_OPTIONS = [
  {
    value: 'full',
    label: 'Full context',
    description: 'All messages stay in the window for a complete audit trail.',
  },
  {
    value: 'sliding',
    label: 'Sliding window',
    description: 'Drop oldest messages when context fills.',
  },
  {
    value: 'summarize',
    label: 'Auto-summarize',
    description: 'Compress old turns into a running summary.',
  },
  {
    value: 'rag',
    label: 'RAG / vector store',
    description: 'Retrieve relevant past content from an external store.',
  },
] as const;

export type StudioMemoryStrategy = (typeof MEMORY_STRATEGY_OPTIONS)[number]['value'];

export const TELEMETRY_CAPTURE_OPTIONS = [
  { key: 'invocationLogs', label: 'Invocation Logs' },
  { key: 'tokenUsage', label: 'Token Usage' },
  { key: 'errorEvents', label: 'Error Events' },
  { key: 'latencyTraces', label: 'Latency Traces' },
  { key: 'toolCallEvents', label: 'Tool Call Events' },
  { key: 'outputSamples', label: 'Output Samples' },
] as const;

export type StudioTelemetryCaptureKey = (typeof TELEMETRY_CAPTURE_OPTIONS)[number]['key'];

export const TELEMETRY_ROUTING_OPTIONS = [
  { value: 'control-plane', label: 'Control Plane (default)' },
  { value: 'workspace', label: 'Workspace analytics' },
  { value: 'external', label: 'External sink' },
] as const;

export type StudioTelemetryRouting = (typeof TELEMETRY_ROUTING_OPTIONS)[number]['value'];

/** Demo version history shown when Version control is enabled (Lovable). */
export const AGENT_VERSION_HISTORY = [
  {
    id: 'v1',
    title: 'Version 1',
    description: 'Initial draft',
    author: 'Aravind',
    at: 'Jun 12, 2026 · 14:18',
    active: false,
  },
  {
    id: 'v2',
    title: 'Version 2',
    description: 'Knowledge boost',
    author: 'Ravi',
    at: 'Jun 28, 2026 · 09:41',
    active: false,
  },
  {
    id: 'v3',
    title: 'Version 3',
    description: 'Marketplace refresh',
    author: 'Aravind',
    at: 'Jul 18, 2026 · 10:24',
    active: true,
  },
  {
    id: 'v4',
    title: 'Version 4',
    description: 'Prompt tuning',
    author: 'Divya',
    at: 'Jul 20, 2026 · 16:02',
    active: false,
  },
] as const;

export const INITIAL_AGENT_SETTINGS_STATE = {
  openSection: 'listing' as StudioAgentSettingsSection | null,
  listingName: '',
  listingCategory: 'Productivity',
  shortTagline: '',
  longDescription: '',
  tags: ['ai', 'assistant'] as string[],
  version: '0.1.0',
  releaseNotes: '',
  versionControlEnabled: false,
  requestTimeout: 60,
  maxSession: 30,
  accessWho: 'anyone' as StudioAccessWho,
  allowedUsers: '',
  memoryStrategy: 'full' as StudioMemoryStrategy,
  maxConversationTurns: 20,
  persistAcrossSessions: false,
  enableTelemetry: false,
  telemetryCapture: {
    invocationLogs: true,
    tokenUsage: true,
    errorEvents: true,
    latencyTraces: true,
    toolCallEvents: false,
    outputSamples: false,
  } as Record<StudioTelemetryCaptureKey, boolean>,
  telemetryRouting: 'control-plane' as StudioTelemetryRouting,
  telemetryDetailsOpen: true,
};

export type StudioAgentSettingsState = typeof INITIAL_AGENT_SETTINGS_STATE;

export function sampleTelemetryPayload(
  listingName: string,
  routing: StudioTelemetryRouting,
): string {
  const slug = (listingName || 'UNSET-Agent').replace(/\s+/g, '-');
  return JSON.stringify(
    {
      agentIdentifier: `REI-${slug}-00000000`,
      timestamp: new Date().toISOString(),
      routing,
      invocation: {
        id: 'inv_abc123',
        input: '<redacted>',
        durationMs: 842,
      },
      trace: {
        spans: [{ name: 'model.call', ms: 612 }],
      },
    },
    null,
    2,
  );
}

/** Preset icon id, or `custom:N` for an uploaded image at customAgentIcons[N]. */
export type StudioAgentIconValue = StudioAgentIconId | `custom:${number}`;

export type StudioFormState = {
  /** Server agent id from Guardrails Save (`POST /v1/agents`); used by knowledge upload APIs. */
  agentId: string;
  agentName: string;
  category: string;
  /** Free-text category when `category === 'other'`. */
  customCategory: string;
  agentDescription: string;
  agentIcon: StudioAgentIconValue;
  /** Data-URL images shown just before the upload tile. */
  customAgentIcons: string[];
  users: StudioUser[];
  businessGoal: string;
  targetAudience: string;
  successMetrics: string[];
  agentPattern: AgentPatternValue;
  /** Instructions step */
  systemPrompt: string;
  tone: StudioToneValue;
  responseStyle: StudioStyleValue;
  examples: string;
  responseFormat: StudioResponseFormat;
  triggerConditions: string;
  /** Guardrails step — selected policy catalog ids. */
  selectedGuardrailPolicyIds: string[];
  /** Model step */
  intelligenceModel: string;
  fallbackModel: string;
  contextWindow: number;
  temperature: number;
  maxTokens: number;
  similarityThreshold: number;
  autonomyLevel: StudioAutonomyLevel;
  extendedThinking: boolean;
  retryPolicy: StudioRetryPolicy;
  /** Shown when retry policy is Custom… */
  maxRetryAttempts: number;
  planning: StudioPlanning;
  maxSteps: number;
  /** Knowledge step */
  knowledgeSourceTab: StudioKnowledgeSourceTab;
  knowledgeFiles: StudioKnowledgeFile[];
  knowledgeCollectionId: string | null;
  knowledgeUploadId: string | null;
  knowledgeCollectionStatus: string | null;
  knowledgeLink: StudioKnowledgeLinkState;
  knowledgeConnector: StudioKnowledgeConnectorState;
  webSearchEnabled: boolean;
  internetAccess: StudioInternetAccess;
  /** Agent Settings step */
  agentSettings: StudioAgentSettingsState;
};

export const INITIAL_STUDIO_FORM_STATE: StudioFormState = {
  agentId: '',
  agentName: '',
  category: '',
  customCategory: '',
  agentDescription: '',
  agentIcon: STUDIO_AGENT_ICON_OPTIONS[0],
  customAgentIcons: [],
  users: [{ name: '', role: 'editor' }],
  businessGoal: '',
  targetAudience: '',
  successMetrics: [''],
  agentPattern: 'assistant',
  systemPrompt: '',
  tone: '',
  responseStyle: '',
  examples: '',
  responseFormat: 'plain-text',
  triggerConditions: '',
  selectedGuardrailPolicyIds: [...LOCKED_GUARDRAIL_POLICY_IDS],
  /** Populated from GET /v1/ih-models when the Model step loads. */
  intelligenceModel: '',
  fallbackModel: '',
  contextWindow: 200000,
  temperature: 0.2,
  maxTokens: 4096,
  similarityThreshold: 0.55,
  autonomyLevel: 'guided',
  extendedThinking: false,
  retryPolicy: 'none',
  maxRetryAttempts: 5,
  planning: 'react',
  maxSteps: 8,
  knowledgeFiles: [],
  knowledgeSourceTab: 'upload',
  knowledgeCollectionId: null,
  knowledgeUploadId: null,
  knowledgeCollectionStatus: null,
  knowledgeLink: { ...INITIAL_KNOWLEDGE_LINK_STATE },
  knowledgeConnector: { ...INITIAL_KNOWLEDGE_CONNECTOR_STATE },
  webSearchEnabled: true,
  internetAccess: 'conditionally-allowed',
  agentSettings: { ...INITIAL_AGENT_SETTINGS_STATE },
};

export function isCustomAgentIcon(
  value: StudioAgentIconValue,
): value is `custom:${number}` {
  return typeof value === 'string' && value.startsWith('custom:');
}

export function customAgentIconIndex(value: `custom:${number}`): number {
  return Number(value.slice('custom:'.length));
}

export function validateIdentityStep(
  state: StudioFormState,
  existingNames: readonly string[] = KNOWN_AGENT_NAMES,
): boolean {
  const name = state.agentName.trim();
  if (!name || name.length > AGENT_NAME_MAX_LENGTH) return false;
  if (isAgentNameTaken(name, existingNames)) return false;
  if (!resolvedCategory(state)) return false;
  if (state.businessGoal.trim().length > BUSINESS_GOAL_MAX_LENGTH) return false;
  if (state.agentDescription.length > DESCRIPTION_MAX_LENGTH) return false;
  if (state.users.some((_, index) => isDuplicateUser(state.users, index))) return false;
  return true;
}

/** Save draft is allowed once Identity mandatories are satisfied. */
export function canSaveStudioDraft(
  state: StudioFormState,
  existingNames: readonly string[] = KNOWN_AGENT_NAMES,
): boolean {
  return validateIdentityStep(state, existingNames);
}

/**
 * Test / Publish only when known mandatories across steps are filled.
 * Additional step gates land as those steps gain AC.
 */
export function canTestOrPublishStudio(state: StudioFormState): boolean {
  return (
    validateIdentityStep(state) &&
    validateInstructionsStep(state) &&
    validateModelStep(state)
  );
}

export function validateInstructionsStep(state: StudioFormState): boolean {
  return state.systemPrompt.trim().length > 0;
}

export function validateModelStep(state: StudioFormState): boolean {
  return state.intelligenceModel.trim().length > 0;
}

/** True when a knowledge row is failed (studio status, API status, or failure_reason). */
export function isKnowledgeFileFailed(file: StudioKnowledgeFile): boolean {
  if (file.status === 'error') return true;
  if (file.errorMessage?.trim()) return true;
  const api = (file.apiStatus ?? '').trim().toLowerCase();
  return api === 'failed' || api === 'fail';
}

/** Knowledge is optional — block Continue while uploads are in flight or failed. */
export function validateKnowledgeStep(state: StudioFormState): boolean {
  return !state.knowledgeFiles.some(
    (file) => isKnowledgeFileFailed(file) || file.status === 'uploading',
  );
}

/** Review / Save & Finish — agent name required (web parity). */
export function validateReviewStep(state: StudioFormState): boolean {
  return state.agentName.trim().length > 0;
}

export function formatKnowledgeBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function knowledgeFileExtLabel(fileName: string): string {
  return fileName.split('.').pop()?.toUpperCase() ?? 'FILE';
}

export function createKnowledgeFilesFromList(
  existing: StudioKnowledgeFile[],
  files: File[],
): { files: StudioKnowledgeFile[]; added: StudioKnowledgeFile[]; error: string | null } {
  if (existing.length + files.length > KNOWLEDGE_MAX_FILES) {
    return {
      files: existing,
      added: [],
      error: `You can upload up to ${KNOWLEDGE_MAX_FILES} files.`,
    };
  }

  const added: StudioKnowledgeFile[] = [];
  for (const file of files) {
    if (file.size > KNOWLEDGE_MAX_FILE_BYTES) {
      return {
        files: existing,
        added: [],
        error: `${file.name} exceeds the 25 MB limit.`,
      };
    }
    added.push({
      id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      status: 'uploading',
      contentType: file.type || undefined,
      file,
    });
  }
  return { files: [...existing, ...added], added, error: null };
}

export function findStudioModel(
  value: string,
  options: readonly StudioModelOption[],
): StudioModelOption | undefined {
  return options.find((model) => model.value === value);
}

export function canNavigateToStep(
  target: SimpleStep,
  current: SimpleStep,
  completed: Set<SimpleStep>,
  steps: SimpleStep[],
): boolean {
  const targetIdx = steps.indexOf(target);
  const currentIdx = steps.indexOf(current);
  if (targetIdx <= currentIdx) return true;
  if (completed.has(target)) return true;
  const prev = steps[targetIdx - 1];
  return prev !== undefined && completed.has(prev);
}
