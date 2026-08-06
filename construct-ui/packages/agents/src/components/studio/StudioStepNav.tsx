import React from 'react';
import type { SimpleStep } from '../../types/studio';
import { EXTEND_STEPS, STEP_LABELS } from '../../types/studio';
import { CheckIcon } from './StudioIcons';

export type StudioStepNavProps = {
  currentStep: SimpleStep;
  completedSteps: Set<SimpleStep>;
  stepOrder: SimpleStep[];
  onStepClick: (step: SimpleStep) => void;
  canNavigateTo: (step: SimpleStep) => boolean;
};

/** Vibrant teal for completed checks + active step dot (Agent Configuration design). */
const STEP_TEAL = '#31c1b1';

/**
 * Compact EXTEND chip sized for the step row.
 * Matches Figma / Untitled UI Badge sm (badge-color) — published canvas-ui
 * Badge sm is 22px tall and reads too heavy next to 14px step labels.
 */
const ExtendBadge: React.FC = () => (
  <span
    data-testid="studio-extend-badge"
    aria-label="Extend capability"
    style={{
      flexShrink: 0,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: 18,
      paddingInline: 6,
      boxSizing: 'border-box',
      borderRadius: 'var(--radius-full, 9999px)',
      border: '1px solid var(--color-border-secondary, #e4e7ec)',
      background: 'var(--color-bg-tertiary, #f2f4f7)',
      color: 'var(--color-text-tertiary, #667085)',
      fontSize: 10,
      fontWeight: 500,
      letterSpacing: '0.04em',
      lineHeight: 1,
      textTransform: 'uppercase',
      whiteSpace: 'nowrap',
    }}
  >
    EXTEND
  </span>
);

const StepIndicator: React.FC<{ isActive: boolean; isDone: boolean }> = ({
  isActive,
  isDone,
}) => {
  if (isDone && !isActive) {
    return (
      <span
        aria-label="Completed"
        data-testid="studio-step-check"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 14,
          height: 14,
          minWidth: 14,
          flexShrink: 0,
          color: STEP_TEAL,
        }}
      >
        <CheckIcon />
      </span>
    );
  }

  return (
    <span
      aria-hidden
      data-testid={isActive ? 'studio-step-dot-active' : 'studio-step-dot'}
      style={{
        width: 8,
        height: 8,
        minWidth: 8,
        flexShrink: 0,
        borderRadius: 'var(--radius-full, 9999px)',
        background: isActive ? STEP_TEAL : 'var(--color-border-primary, #d0d5dd)',
      }}
    />
  );
};

/**
 * Step list — completed = teal check (left), active = teal dot + white pill, upcoming = gray dot.
 */
export const StudioStepNav: React.FC<StudioStepNavProps> = ({
  currentStep,
  completedSteps,
  stepOrder,
  onStepClick,
  canNavigateTo,
}) => (
  <nav
    aria-label="Agent configuration steps"
    style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 2,
      flex: '1 1 auto',
      minHeight: 0,
      overflowY: 'auto',
    }}
  >
    {stepOrder.map((step) => {
      const isActive = step === currentStep;
      const isDone = completedSteps.has(step);
      const allowed = canNavigateTo(step);
      const disabled = !allowed && !isActive;
      const isExtend = EXTEND_STEPS.has(step);
      const labelEmphasis = isActive || isDone;

      return (
        <button
          key={step}
          type="button"
          onClick={() => {
            if (allowed) onStepClick(step);
          }}
          disabled={disabled}
          aria-current={isActive ? 'step' : undefined}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            padding: '8px 10px',
            margin: 0,
            border: isActive
              ? '1px solid var(--color-border-secondary, #e4e7ec)'
              : '1px solid transparent',
            borderRadius: 10,
            background: isActive ? 'var(--color-bg-primary, #ffffff)' : 'transparent',
            boxShadow: isActive ? 'var(--shadow-xs, 0 1px 2px rgba(15, 23, 42, 0.06))' : 'none',
            color: labelEmphasis
              ? 'var(--color-text-primary, #101828)'
              : 'var(--color-text-tertiary, #98a2b3)',
            font: 'inherit',
            fontSize: 14,
            fontWeight: isActive ? 600 : 500,
            lineHeight: 1.4,
            textAlign: 'left',
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.55 : 1,
          }}
        >
          <StepIndicator isActive={isActive} isDone={isDone} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {STEP_LABELS[step]}
          </span>
          {isExtend && <ExtendBadge />}
        </button>
      );
    })}
  </nav>
);
