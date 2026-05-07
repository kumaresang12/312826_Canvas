export type ChatMessage = {
  from?: 'user' | 'agent';
  text: string;
  action?: { label: string; icon?: string; onClick?: () => void; done?: boolean };
  agentTask?: boolean;
  kpiChip?: { label: string; value: string };
  referenceCard?: { label: string };
};
