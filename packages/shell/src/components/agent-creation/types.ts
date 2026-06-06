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

import { img } from "../../utils/assets";

export const AGENT_ICONS = [
  img("robo.svg"),
  img("brain.svg"),
  img("heart.svg"),
  img("thunder.svg"),
  img("graph.svg"),
  img("rain-cloud.svg"),
];
