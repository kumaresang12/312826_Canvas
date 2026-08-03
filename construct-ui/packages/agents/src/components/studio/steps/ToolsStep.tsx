import React from 'react';
import { StepShell } from './StepShell';

/** Tools step — callable tools and actions (Extend). */
export const ToolsStep: React.FC = () => (
  <StepShell title="Tools" subtitle="Enable tools the agent can call while it works.">
    <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-tertiary, #94a3b8)' }}>
      Tools catalog will land in a later phase.
    </p>
  </StepShell>
);
