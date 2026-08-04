import React, { useId } from 'react';
import { ChevronDownIcon } from './StudioIcons';
import {
  fieldHintStyle,
  fieldInputStyle,
  fieldLabelStyle,
  fieldRootStyle,
} from './studioFieldStyles';

export type StudioSelectOption = {
  value: string;
  label: string;
};

export type StudioSelectFieldProps = {
  label?: string;
  'aria-label'?: string;
  placeholder?: string;
  value: string;
  options: readonly StudioSelectOption[];
  onChange: (value: string) => void;
  hint?: string;
  isRequired?: boolean;
};

/**
 * Native select chrome matching design-token inputs + brand focus ring.
 * Prefer canvas-ui `Select` when the published package API is adopted end-to-end.
 */
export const StudioSelectField: React.FC<StudioSelectFieldProps> = ({
  label,
  'aria-label': ariaLabel,
  placeholder = 'Select…',
  value,
  options,
  onChange,
  hint,
  isRequired = false,
}) => {
  const autoId = useId();
  const selectId = autoId;

  return (
    <div style={fieldRootStyle}>
      {label ? (
        <label htmlFor={selectId} style={fieldLabelStyle}>
          {label}
          {isRequired ? (
            <span aria-hidden style={{ color: 'var(--color-fg-error-primary, #d92d20)' }}>
              {' '}
              *
            </span>
          ) : null}
        </label>
      ) : null}
      <div style={{ position: 'relative', width: '100%' }}>
        <select
          id={selectId}
          aria-label={ariaLabel ?? label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            ...fieldInputStyle,
            appearance: 'none',
            WebkitAppearance: 'none',
            paddingRight: 36,
            cursor: 'pointer',
            color: value
              ? 'var(--color-text-primary, #101828)'
              : 'var(--color-text-placeholder, var(--color-text-tertiary, #667085))',
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-border-brand-solid, #46afb8)';
            e.currentTarget.style.boxShadow =
              '0 0 0 4px var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))';
          }}
          onBlur={(e) => {
            e.currentTarget.style.borderColor = '';
            e.currentTarget.style.boxShadow = '';
          }}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden
          style={{
            position: 'absolute',
            right: 12,
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            color: 'var(--color-fg-tertiary, #98a2b3)',
            display: 'inline-flex',
          }}
        >
          <ChevronDownIcon />
        </span>
      </div>
      {hint ? <span style={fieldHintStyle}>{hint}</span> : null}
    </div>
  );
};
