export type AgentCreationStep =
  | "identity"
  | "instructions"
  | "intelligence"
  | "knowledge"
  | "preview"
  | "publish";

export type AgentProtocol = "http" | "sdk";

export interface AgentCreationState {
  agentName: string;
  agentIcon: string; // emoji or icon identifier
  agentDescription: string;
  protocol: AgentProtocol;
  instructions?: string;
  instruction_template?: string;
  intelligence?: string;
  intelligenceModel?: string;
  intelligencePromptExamples?: Array<{
    id: string;
    text: string;
    enabled: boolean;
  }>;
  knowledgeFiles?: import("./CreateAgentKnowledge").KnowledgeFile[];
  deployUrl?: string; // Lambda function URL
}

export const AGENT_CREATION_STEPS: Record<
  AgentCreationStep,
  { label: string; order: number }
> = {
  identity: { label: "Identity", order: 0 },
  instructions: { label: "Instructions", order: 1 },
  intelligence: { label: "Intelligence", order: 2 },
  knowledge: { label: "Knowledge", order: 3 },
  preview: { label: "Test & Preview", order: 4 },
  publish: { label: "Publish", order: 5 },
};

export const AGENT_ICONS = ["😊", "🤖", "❤️", "⚡", "📊", "⭐"];
