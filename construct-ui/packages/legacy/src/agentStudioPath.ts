/**
 * Agent Studio under Reinvention `/home` chrome (same as Agents list).
 * Edit intent uses query param `?agentId=` so the id is visible in the URL.
 * Location state `{ editAgentId }` is still accepted as a fallback by Studio.
 */
export const AGENT_STUDIO_PATH = '/home/agents/studio';

export type AgentStudioLocationState = {
  editAgentId?: string;
};

/** Studio path with agent id in the query string, e.g. `/home/agents/studio?agentId=…`. */
export function agentStudioEditPath(agentId: string): string {
  const id = agentId.trim();
  const params = new URLSearchParams({ agentId: id });
  return `${AGENT_STUDIO_PATH}?${params.toString()}`;
}

/** @deprecated Prefer `agentStudioEditPath` so the id appears in the URL. */
export function agentStudioEditNavigateOptions(agentId: string): {
  state: AgentStudioLocationState;
} {
  return { state: { editAgentId: agentId.trim() } };
}
