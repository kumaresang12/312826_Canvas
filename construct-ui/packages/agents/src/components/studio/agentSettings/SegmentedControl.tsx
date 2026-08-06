import React from 'react';
import type { StudioAccessWho } from '../../../types/studio';
import { ACCESS_WHO_OPTIONS } from '../../../types/studio';

export type SegmentedControlProps = {
  value: StudioAccessWho;
  onChange: (value: StudioAccessWho) => void;
};

export const SegmentedControl: React.FC<SegmentedControlProps> = ({ value, onChange }) => (
  <div
    role="group"
    aria-label="Who can run this agent"
    style={{
      display: 'inline-flex',
      width: '100%',
      maxWidth: '100%',
      boxSizing: 'border-box',
      padding: 3,
      borderRadius: 10,
      border: '1px solid var(--color-border-secondary, #e5e7eb)',
      background: 'var(--color-bg-secondary, #f9fafb)',
      gap: 2,
    }}
  >
    {ACCESS_WHO_OPTIONS.map((option) => {
      const active = value === option.value;
      return (
        <button
          key={option.value}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(option.value)}
          style={{
            flex: 1,
            margin: 0,
            padding: '9px 12px',
            border: 'none',
            borderRadius: 8,
            background: active ? 'var(--color-fg-brand-primary, #46afb8)' : 'transparent',
            color: active
              ? 'var(--color-fg-white, #ffffff)'
              : 'var(--color-text-secondary, #6b7280)',
            font: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
