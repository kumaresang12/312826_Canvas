/**
 * Journey step badge helpers.
 * When status is "review" but primaryAgent.agentId exists, show Ready for Execution (blue >>)
 * instead of Agent Missing (red robot).
 */

export function getPrimaryAgentIdFromStep(
  step: Record<string, unknown> | null | undefined,
): string | undefined {
  if (!step) return undefined;

  const primaryAgent = step.primaryAgent ?? step.primary_agent;
  if (primaryAgent && typeof primaryAgent === 'object') {
    const record = primaryAgent as Record<string, unknown>;
    const id = record.agentId ?? record.agent_id;
    if (typeof id === 'string' && id.trim().length > 0) {
      return id.trim();
    }
  }

  return undefined;
}

/** Map draft execution status to the status used for badge icon selection. */
export function resolveJourneyStepBadgeStatus(
  status: string | undefined,
  primaryAgentId?: string | null,
): string {
  const normalized =
    typeof status === 'string' ? status.trim().toLowerCase() : '';

  if (normalized === 'review' && primaryAgentId) {
    return 'ready';
  }

  return normalized;
}
