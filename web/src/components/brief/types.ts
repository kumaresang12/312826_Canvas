export type AgentStatus = 'queued' | 'running' | 'done';

export type AgentInfo = {
  id: string;
  letter: string;
  name: string;
  color: string;
  status: AgentStatus;
  progress: number;
  detail: string;
};

export type ChatMessage = {
  from?: 'user' | 'agent';
  text: string;
  action?: { label: string; icon?: string; onClick?: () => void; done?: boolean };
  /**
   * RIAI-3656 (Stream G) — Inline button group under a bot bubble.
   * Used for fork-the-flow prompts (e.g. Pre-fill vs Do-it-yourself).
   */
  actions?: Array<{ label: string; onClick: () => void }>;
  agentTask?: AgentInfo[];
  kpiChip?: { label: string; value: string };
  referenceCard?: { label: string };
};
