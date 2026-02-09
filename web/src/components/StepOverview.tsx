import { Typography } from '@reinvention-ai/canvas-core';
import type { FC } from 'react';

import type { StrategyFlowStep } from '../utils/strategyFlowTypes';

interface StepOverviewProps {
  /** Full step data from strategy flow. */
  step?: StrategyFlowStep | null;
  stepId?: string | null;
  phaseId?: string | null;
}

const StepOverview: FC<StepOverviewProps> = ({ step, stepId, phaseId }) => {
  if (!step && !stepId) {
    return (
      <div className="text-zinc-500 text-sm">
        Select a step on the canvas to view its details.
      </div>
    );
  }

  if (!step) {
    return (
      <div className="text-zinc-500 text-sm">
        Step {stepId ?? 'unknown'} (phase: {phaseId ?? '—'}). No details available.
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
        {step.title}
      </Typography>
      {detailRow('Step ID', step.id)}
      {detailRow('Phase ID', step.phaseId)}
      {detailRow('Parent Step', step.parentStepId ?? 'None (top-level)')}
      {detailRow('Description', step.description)}
      {detailRow('Order', String(step.order))}
      {step.stepIndex != null && detailRow('Step index', String(step.stepIndex))}
      {detailRow('Status', step.status)}
      {detailRow('Step type', step.stepType)}
      {step.count != null && detailRow('Count', String(step.count))}
      {detailRow('Has actions', step.hasActions ? 'Yes' : 'No')}
      {step.mapStepId != null && detailRow('Maps to step', step.mapStepId)}
      {step.agent != null && detailRow('Agent', step.agent.name)}
      {step.users != null && step.users.length > 0 && detailRow('Users', step.users.map((u) => u.name).join(', '))}
      {step.documents != null && step.documents.length > 0 && detailRow('Documents', step.documents.map((d) => d.name).join(', '))}
    </div>
  );
};

export default StepOverview;
