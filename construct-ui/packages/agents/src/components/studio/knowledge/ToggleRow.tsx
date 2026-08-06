import React from 'react';
import { Toggle } from '@riai/canvas-ui';

export type ToggleRowProps = {
  label: string;
  isSelected: boolean;
  onChange: (value: boolean) => void;
};

export const ToggleRow: React.FC<ToggleRowProps> = ({ label, isSelected, onChange }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      minWidth: 0,
    }}
  >
    <span style={{ fontSize: 13, color: 'var(--color-text-primary, #0f172a)' }}>{label}</span>
    <Toggle aria-label={label} isSelected={isSelected} onChange={onChange} />
  </div>
);
