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
  { labelKey: string; order: number }
> = {
  identity: { labelKey: "steps?.identity", order: 0 },
  instructions: { labelKey: "steps?.instructions", order: 1 },
  intelligence: { labelKey: "steps?.intelligence", order: 2 },
  knowledge: { labelKey: "steps?.knowledge", order: 3 },
  catalog: { labelKey: "steps?.catalog", order: 4 },
  roi: { labelKey: "steps?.roi", order: 5 },
  preview: { labelKey: "steps?.preview", order: 6 },
  publish: { labelKey: "steps?.publish", order: 7 },
};

import { img } from "../../utils/assets";

export const AGENT_ICONS = [
  img("robo.svg"),
  img("brain.svg"),
  img("heart.svg"),
  img("thunder.svg"),
  img("graph.svg"),
  img("rain-cloud.svg"),
];
