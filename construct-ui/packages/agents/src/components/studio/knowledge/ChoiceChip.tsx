import React from 'react';

export type ChoiceChipProps = {
  label: string;
  active: boolean;
  onClick: () => void;
};

export const ChoiceChip: React.FC<ChoiceChipProps> = ({ label, active, onClick }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    style={{
      margin: 0,
      padding: '8px 14px',
      borderRadius: 8,
      border: `1px solid ${
        active
          ? 'var(--color-border-brand-solid, #46afb8)'
          : 'var(--color-border-secondary, #e5e7eb)'
      }`,
      background: active
        ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.12))'
        : 'var(--color-bg-primary, #ffffff)',
      color: active
        ? 'var(--color-fg-brand-primary, #46afb8)'
        : 'var(--color-text-secondary, #6b7280)',
      font: 'inherit',
      fontSize: 13,
      fontWeight: 500,
      cursor: 'pointer',
      whiteSpace: 'nowrap',
    }}
  >
    {label}
  </button>
);
