import React from 'react';
import { StepShell } from './StepShell';

/** Connectors step — external system connections (Extend). */
export const ConnectorsStep: React.FC = () => (
  <StepShell
    title="Connectors"
    subtitle="Connect external systems this agent can read from or write to."
  >
    <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-tertiary, #94a3b8)' }}>
      Connector catalog will land in a later phase.
    </p>
  </StepShell>
);
