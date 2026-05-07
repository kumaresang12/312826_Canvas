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
  agentTask?: AgentInfo[];
  kpiChip?: { label: string; value: string };
  referenceCard?: { label: string };
};
