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

  // Agent identity & access (RIAI-6196)
  agentType?: string;
  owner?: string;
  team?: string;
  permissions?: string[];
  expiresAt?: string; // ISO date (YYYY-MM-DD) or full ISO timestamp

  instructions?: string;
  instruction_template?: string;
  intelligence?: string;
  intelligenceModel?: string;
  intelligencePromptExamples?: Array<{ id: string; text: string; enabled: boolean }>;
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

// ── Agent identity taxonomy (RIAI-6196) — mirrors backend core/permissions.py ──
export const DEFAULT_AGENT_TYPE = "assistant";

export const AGENT_TYPE_OPTIONS = [
  "assistant",
  "classifier",
  "retriever",
  "executor",
] as const;

export const AGENT_PERMISSION_POLICY: Record<string, string[]> = {
  assistant: ["agent:invoke", "kb:read", "memory:read", "tools:web_search"],
  classifier: ["agent:invoke", "kb:read", "tools:web_search"],
  retriever: ["agent:invoke", "kb:read", "memory:read", "tools:web_search"],
  executor: [
    "agent:invoke",
    "kb:read",
    "memory:read",
    "memory:write",
    "tools:web_search",
    "tools:mcp",
  ],
};

export const PERMISSION_LABELS: Record<string, string> = {
  "agent:invoke": "Invoke agent",
  "kb:read": "Read knowledge base",
  "memory:read": "Read memory",
  "memory:write": "Write memory",
  "tools:web_search": "Web search",
  "tools:mcp": "MCP tools",
  "connectors:read": "Read connectors",
  "connectors:write": "Write connectors",
};

/** Permissions allowed for an agent_type (falls back to the default policy). */
export function allowedPermissionsFor(agentType?: string): string[] {
  return (
    AGENT_PERMISSION_POLICY[agentType ?? DEFAULT_AGENT_TYPE] ??
    AGENT_PERMISSION_POLICY[DEFAULT_AGENT_TYPE]
  );
}

import { img } from "../../utils/assets";

export const AGENT_ICONS = [
  img("robo.svg"),
  img("brain.svg"),
  img("heart.svg"),
  img("thunder.svg"),
  img("graph.svg"),
  img("rain-cloud.svg"),
];
