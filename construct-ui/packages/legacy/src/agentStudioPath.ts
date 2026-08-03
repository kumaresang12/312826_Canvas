/**
 * Agent Studio under Reinvention `/home` chrome (same as Agents list).
 * Edit intent uses location state `{ editAgentId }` (web Canvas parity) — not query params.
 */
export const AGENT_STUDIO_PATH = '/home/agents/studio';

export type AgentStudioLocationState = {
  editAgentId?: string;
};

export function agentStudioEditNavigateOptions(agentId: string): {
  state: AgentStudioLocationState;
} {
  return { state: { editAgentId: agentId.trim() } };
}
