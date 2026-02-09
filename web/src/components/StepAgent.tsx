import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

interface StepAgentProps {
  /** Step data from strategy flow (contains agent when assigned). */
  step?: StrategyFlowStep | null;
}

const StepAgent: FC<StepAgentProps> = ({ step }) => {
  const agent = step?.agent;

  if (!step) {
    return (
      <div className="text-zinc-500 text-sm">
        Select a step to view agent details.
      </div>
    );
  }

  if (!agent) {
    return (
      <div className="text-zinc-500 text-sm">
        No agent assigned to this step.
      </div>
    );
  }

  const detailRow = (label: string, value: React.ReactNode) => (
    <div className="flex flex-wrap gap-2 py-2 border-b border-zinc-200/50 last:border-0">
      <span className="text-zinc-500 text-sm font-medium min-w-[8rem]">{label}</span>
      <span className="text-zinc-800 text-sm">{value ?? '—'}</span>
    </div>
  );

  return (
    <div className="space-y-1">
      <Typography variant="h4" as="h3" className="mb-3">
        Agent
      </Typography>
      {detailRow('Name', agent.name)}
      {agent.id != null && detailRow('ID', String(agent.id))}
      {agent.description != null && detailRow('Description', String(agent.description))}
    </div>
  );
};

export default StepAgent;
