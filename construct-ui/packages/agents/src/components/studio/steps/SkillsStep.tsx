import React from 'react';
import { StepShell } from './StepShell';

/** Skills step — reusable skill packs (Extend). */
export const SkillsStep: React.FC = () => (
  <StepShell title="Skills" subtitle="Attach reusable skills that extend what this agent can do.">
    <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-tertiary, #94a3b8)' }}>
      Skills catalog will land in a later phase.
    </p>
  </StepShell>
);
