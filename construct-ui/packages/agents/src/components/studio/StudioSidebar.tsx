import React from 'react';
import type { SimpleStep } from '../../types/studio';
import { StudioStepNav } from './StudioStepNav';
import { ProfileStrength } from './ProfileStrength';

export type StudioSidebarProps = {
  currentStep: SimpleStep;
  completedSteps: Set<SimpleStep>;
  stepOrder: SimpleStep[];
  onStepClick: (step: SimpleStep) => void;
  canNavigateTo: (step: SimpleStep) => boolean;
  profilePercent: number;
};

/**
 * Left Agent Configuration column — step nav + pinned Profile Strength.
 * Single right border; no horizontal rule through this rail.
 */
export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  currentStep,
  completedSteps,
  stepOrder,
  onStepClick,
  canNavigateTo,
  profilePercent,
}) => (
  <aside
    data-testid="agent-studio-sidebar"
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '1rem',
      flex: '0 0 15rem',
      width: '15rem',
      minWidth: 'min(100%, 15rem)',
      maxWidth: '15rem',
      alignSelf: 'stretch',
      minHeight: 0,
      padding: '1.25rem 0.875rem 0',
      boxSizing: 'border-box',
      borderRight: '1px solid var(--color-border-secondary, #e5e7eb)',
      background: 'var(--color-bg-secondary, #f8fafc)',
      overflow: 'hidden',
    }}
  >
    <span
      style={{
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        color: 'var(--color-text-tertiary, #94a3b8)',
        flexShrink: 0,
        paddingInline: 10,
      }}
    >
      Agent Configuration
    </span>
    <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
      <StudioStepNav
        currentStep={currentStep}
        completedSteps={completedSteps}
        stepOrder={stepOrder}
        onStepClick={onStepClick}
        canNavigateTo={canNavigateTo}
      />
    </div>
    {/* No top border — horizontal rule lives only on the main-column footer. */}
    <div
      style={{
        flexShrink: 0,
        padding: '0.75rem 0 1rem',
        boxSizing: 'border-box',
      }}
    >
      <ProfileStrength percent={profilePercent} />
    </div>
  </aside>
);
