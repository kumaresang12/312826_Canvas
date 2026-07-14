import type { AgentCreationState } from "./types";
import type { KnowledgeFile } from "./CreateAgentKnowledge";

// ── Step definitions ─────────────────────────────────────────────────────────
export type SimpleStep =
  | "description"
  | "instructions"
  | "model"
  | "knowledge"
  | "connectors"
  | "tools"
  | "skills"
  | "guardrails"
  | "deploy"
  | "review";

export const SIMPLE_STEPS: SimpleStep[] = [
  "description",
  "instructions",
  "model",
  "knowledge",
  "guardrails",
  "review",
];

export const EXPERT_STEPS: SimpleStep[] = [
  "description",
  "instructions",
  "model",
  "knowledge",
  "connectors",
  "tools",
  "skills",
  "guardrails",
  "deploy",
  "review",
];

export const STEP_LABELS: Record<SimpleStep, string> = {
  description:  "Description",
  instructions: "Instructions",
  model:        "Model",
  knowledge:    "Knowledge",
  connectors:   "Connectors",
  tools:        "Tools",
  skills:       "Skills",
  guardrails:   "Guardrails",
  deploy:       "Deploy",
  review:       "Review",
};

// ── Shared user type ──────────────────────────────────────────────────────────
export interface SimpleUser {
  id: string;
  name: string;
  role: "Viewer" | "Editor" | "Admin";
}

// ── Main component props ──────────────────────────────────────────────────────
export interface AgentCreationProps {
  state: AgentCreationState;
  onStateChange: React.Dispatch<React.SetStateAction<AgentCreationState>>;
  mode?: "simple" | "expert";
  onFinish?: (merged: AgentCreationState) => void;
  onSaveDraft?: (merged: AgentCreationState) => void;
  isEditMode?: boolean;
}

// ── Instructions ──────────────────────────────────────────────────────────────
export interface InstructionsState {
  systemPrompt: string;
  tone: string;
  style: string;
  examples: string;
  guardrails: string;
}

// ── Guardrails ────────────────────────────────────────────────────────────────
export interface GuardrailsState {
  guardrailsText: string;
  policies: string[];
  escalationContact: string;
  condition: string;
  reviewer: string;
  action: string;
}

export const POLICY_OPTIONS = [
  { value: "data-privacy",     label: "Data Privacy Policy" },
  { value: "content-safety",   label: "Content Safety Policy" },
  { value: "access-control",   label: "Access Control Policy" },
  { value: "compliance",       label: "Compliance & Regulatory" },
];

// ── Model ─────────────────────────────────────────────────────────────────────
export type RoutingPreference = "faster-cheaper" | "best-quality" | "lowest-latency";

export const ROUTING_OPTIONS: { value: RoutingPreference; label: string }[] = [
  { value: "faster-cheaper", label: "Faster · Cheaper" },
  { value: "best-quality",   label: "Best Quality" },
  { value: "lowest-latency", label: "Lowest Latency" },
];

export const MODEL_OPTIONS = [
  { value: "claude-opus-4-5",   label: "claude-opus-4-5" },
  { value: "claude-sonnet-4-6", label: "claude-sonnet-4-6" },
  { value: "claude-haiku-4-5",  label: "claude-haiku-4-5" },
  { value: "claude-haiku-4-0",  label: "claude-haiku-4-0" },
  { value: "nova-pro",          label: "amazon.nova-pro" },
  { value: "nova-lite",         label: "amazon.nova-lite" },
  { value: "nova-micro",        label: "amazon.nova-micro" },
];

export interface ModelExpertState {
  primaryModel: string;
  fallbackModel: string;
  contextWindow: number;
  temperature: number;
  maxTokens: number;
  autonomyLevel: string;
  extendedThinking: boolean;
  retryPolicy: string;
  planning: string;
  maxSteps: number;
}

export const DEFAULT_MODEL_EXPERT: ModelExpertState = {
  primaryModel:     "claude-sonnet-4-6",
  fallbackModel:    "claude-haiku-4-5",
  contextWindow:    200000,
  temperature:      0.2,
  maxTokens:        4096,
  autonomyLevel:    "guided",
  extendedThinking: false,
  retryPolicy:      "once",
  planning:         "react",
  maxSteps:         8,
};

// ── Knowledge ─────────────────────────────────────────────────────────────────
export interface KnowledgeExpertState {
  retrievalStrategy: string;
  freshnessWindowDays: number;
  alwaysCiteSources: boolean;
  reranking: boolean;
  chunkSize: number;
  topK: number;
  memoryShortTerm: boolean;
  memoryLongTerm: boolean;
  memoryScope: string;
  retentionWindow: string;
  memoryScopeGovernance: string;
  piiHandling: string;
  dataResidency: string;
  allowUserOptOut: boolean;
}

export const DEFAULT_KNOWLEDGE_EXPERT: KnowledgeExpertState = {
  retrievalStrategy:     "hybrid",
  freshnessWindowDays:   30,
  alwaysCiteSources:     true,
  reranking:             false,
  chunkSize:             1024,
  topK:                  5,
  memoryShortTerm:       true,
  memoryLongTerm:        false,
  memoryScope:           "per-session",
  retentionWindow:       "30-days",
  memoryScopeGovernance: "per-user",
  piiHandling:           "redact",
  dataResidency:         "us",
  allowUserOptOut:       true,
};

// ── Deploy ────────────────────────────────────────────────────────────────────
export interface DeployState {
  environment: string;
  invocationProtocol: string;
  listingName: string;
  listingCategory: string;
  shortTagline: string;
  longDescription: string;
  tags: string[];
  visibility: "private" | "organization" | "marketplace";
  version: string;
  releaseChannel: "dev" | "staging" | "production";
  releaseNotes: string;
  rolloutStrategy: "instant" | "canary" | "scheduled";
  concurrency: number;
  requestTimeout: number;
  maxSession: number;
  minReplicas: number;
  maxReplicas: number;
  scaleToZero: boolean;
  accessLevel: "anyone" | "orgs" | "users";
  exposeRestEndpoint: boolean;
  rateLimitPerUser: number;
  perSessionMessageCap: number;
  loggingLevel: string;
  traceSampling: number;
  auditLogRetention: number;
  errorBudgetThreshold: number;
  alertChannel: string;
  redactPii: boolean;
  telemetryExpanded: boolean;
  enableTelemetry: boolean;
}

export const LISTING_CATEGORIES = [
  "Productivity", "Analytics", "Customer Support", "HR & People",
  "Finance", "Sales", "Engineering", "Marketing", "Legal", "Healthcare", "Other",
];

// Re-export upstream types consumed by steps
export type { AgentCreationState, KnowledgeFile };
