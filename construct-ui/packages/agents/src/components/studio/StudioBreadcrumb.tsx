import React from 'react';
import type { SimpleStep } from '../../types/studio';
import { STEP_LABELS } from '../../types/studio';

export type StudioBreadcrumbProps = {
  modeTitle: string;
  currentStep: SimpleStep;
  stepIndex: number;
  stepCount: number;
};

export const StudioBreadcrumb: React.FC<StudioBreadcrumbProps> = ({
  modeTitle,
  currentStep,
  stepIndex,
  stepCount,
}) => (
  <nav
    aria-label="Breadcrumb"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: '0.25rem 0.75rem',
      padding: '0.75rem 1.5rem',
      borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
      flexShrink: 0,
      position: 'relative',
      zIndex: 1,
      background: 'transparent',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        minWidth: 0,
        fontSize: 13,
        color: 'var(--color-text-secondary, #6b7280)',
      }}
    >
      <span>Agent Studio</span>
      <span aria-hidden>/</span>
      <span>{modeTitle}</span>
      <span aria-hidden>/</span>
      <span style={{ color: 'var(--color-text-primary, #1f2937)', fontWeight: 600 }}>
        {STEP_LABELS[currentStep]}
      </span>
    </div>
    <span
      style={{
        fontSize: 13,
        color: 'var(--color-text-secondary, #6b7280)',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      Step {stepIndex} of {stepCount}
    </span>
  </nav>
);
