export type AgentCreationStep =
  | "identity"
  | "instructions"
  | "intelligence"
  | "knowledge"
  | "catalog"
  | "roi"
  | "preview"
  | "publish";

export type AgentProtocol = "http" | "a2a";

export interface AgentCreationState {
  agentName: string;
  agentIcon: string;
  agentDescription: string;
  protocol: AgentProtocol;
  instructions?: string;
  instruction_template?: string;
  intelligence?: string;
  intelligenceModel?: string;
  intelligencePromptExamples?: Array<{ id: string; text: string; enabled: boolean }>;
  connectors?: string[];  // selected connector IDs
  knowledgeFiles?: import("./CreateAgentKnowledge").KnowledgeFile[];
  deployUrl?: string;

  // Catalog Info
  version?: string;
  license?: string;
  publisher?: string;
  domain?: string[];
  department?: string;
  capabilities?: string[];
  integration?: string[];
  category?: { name: string; values: string[] }[];
  usecases?: { title: string; description: string }[];
  audience?: string[];
  catalogMedia?: { coverImage?: string; galleryImages?: string[]; demoVideo?: string; architecturalDiagram?: string };
  catalogDocumentation?: { wiki?: string; userGuide?: string; apiDocumentation?: string };
  catalogMetaData?: { tagsAndkeywords?: string; ownerContact?: string; supportChannel?: string };

  // ROI & Value
  roiBusinessOutcomes?: { expectedBusinessOutcome?: string; problemBeingSolved?: string };
  roiCurrentBaseline?: { monthlyManualCost?: string; monthlyManualHours?: string };
  roiPricing?: { pricingModel?: string; basePrice?: string; pricePerRun?: string; timeSavedPerRun?: string; estimatedRunsPerMonth?: string; estimatedMonthlyPrice?: string };
  roiImpactSummary?: string;
  roiErrorReduction?: string;
  roiPaybackPeriod?: string;
  performanceStats?: { label: string; value: string }[];

  // Simple-mode extras (not collected in expert wizard steps)
  businessGoal?: string;
  agentPattern?: string;
  simpleGuardrails?: {
    policies?: string[];
    guardrailsText?: string;
    escalationContact?: string;
    condition?: string;
    reviewer?: string;
    action?: string;
  };
  simpleInstructions?: {
    systemPrompt?: string;
    tone?: string;
    style?: string;
    examples?: string;
    guardrails?: string;
  };
  modelExpert?: {
    primaryModel?: string;
    fallbackModel?: string;
    contextWindow?: number;
    temperature?: number;
    maxTokens?: number;
    autonomyLevel?: string;
    extendedThinking?: boolean;
    retryPolicy?: string;
    planning?: string;
    maxSteps?: number;
  };
  knowledgeExpert?: {
    retrievalStrategy?: string;
    freshnessWindowDays?: number;
    alwaysCiteSources?: boolean;
    reranking?: boolean;
    chunkSize?: number;
    topK?: number;
    memoryShortTerm?: boolean;
    memoryLongTerm?: boolean;
    memoryScope?: string;
    retentionWindow?: string;
    memoryScopeGovernance?: string;
    piiHandling?: string;
    dataResidency?: string;
    allowUserOptOut?: boolean;
  };

  /** Authorized users for this agent */
  agentUsers?: { name: string; user_id: string; permission: string }[];

  // Agent metadata (top-level API fields)
  environment?: string;
  targetAudience?: string;
  successMetrics?: string[];
  effectiveInstructions?: string;
  promptHealth?: Record<string, unknown>;

  /** Built-in tools enabled for this agent (expert mode) */
  enabledTools?: string[];

  /** Full deploy / runtime configuration captured from the Deploy step (expert mode) */
  deployConfig?: {
    environment?: string;
    invocationProtocol?: string;
    // Marketplace listing
    listingName?: string;
    listingCategory?: string;
    shortTagline?: string;
    longDescription?: string;
    tags?: string[];
    visibility?: "private" | "organization" | "marketplace";
    // Version & release
    version?: string;
    releaseChannel?: "dev" | "staging" | "production";
    releaseNotes?: string;
    rolloutStrategy?: "instant" | "canary" | "scheduled";
    // Runtime
    concurrency?: number;
    requestTimeout?: number;
    maxSession?: number;
    minReplicas?: number;
    maxReplicas?: number;
    scaleToZero?: boolean;
    // Access & entitlements
    accessLevel?: "anyone" | "orgs" | "users";
    exposeRestEndpoint?: boolean;
    rateLimitPerUser?: number;
    perSessionMessageCap?: number;
    // Observability
    loggingLevel?: string;
    traceSampling?: number;
    auditLogRetention?: number;
    errorBudgetThreshold?: number;
    alertChannel?: string;
    redactPii?: boolean;
    enableTelemetry?: boolean;
  };
}

export const AGENT_CREATION_STEPS: Record<
  AgentCreationStep,
  { label: string; order: number }
> = {
  identity: { label: "Identity", order: 0 },
  instructions: { label: "Instructions", order: 1 },
  intelligence: { label: "Intelligence", order: 2 },
  knowledge: { label: "Knowledge", order: 3 },
  catalog: { label: "Catalog Info", order: 4 },
  roi: { label: "ROI & Value", order: 5 },
  preview: { label: "Test & Preview", order: 6 },
  publish: { label: "Publish", order: 7 },
};

import { img } from "@/utils/assets";

export const AGENT_ICONS = [
  img("Icons/puzzle.svg"),   // toolbox / briefcase
  img("message-plus.svg"),   // chat bubble        (images/)
  img("heart.svg"),          // heart              (images/)
  img("thunder.svg"),        // lightning bolt     (images/)
  img("graph.svg"),          // bar chart          (images/)
  img("star.svg"),           // star               (images/)
  img("Icons/web.svg"),      // globe
  img("stars.svg"),          // sparkles           (images/)
  img("compass.svg"),        // compass            (images/)
  img("Icons/rocket.svg"),   // rocket
  img("Icons/shield.svg"),   // shield
  img("Icons/medal.svg"),    // graduation cap / medal
  img("lightbulb.svg"),      // idea / lightbulb   (images/)
];
