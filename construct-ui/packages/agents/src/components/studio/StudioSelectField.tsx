import React, { useId } from 'react';
import { ChevronDownIcon } from './StudioIcons';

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
 * Native select chrome matching framework TextField (`ui-text-field*`) + brand focus ring.
 *
 * Framework source exports `Select` / `SelectItem`, but the published CodeArtifact
 * `@riai/canvas-ui` build used by construct-ui does not yet. This control mirrors the
 * Lovable Categories dropdown (native list + teal focus border).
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
    <div className="ui-text-field" style={{ width: '100%', minWidth: 0 }}>
      {label ? (
        <label htmlFor={selectId} className="ui-text-field__label">
          {label}
          {isRequired ? (
            <span aria-hidden style={{ color: 'var(--color-fg-error-primary, #d92d20)' }}>
              {' '}
              *
            </span>
          ) : null}
        </label>
      ) : null}
      <div className="ui-text-field__input-wrapper">
        <select
          id={selectId}
          aria-label={ariaLabel ?? label}
          className="ui-text-field__input ui-text-field__input--md"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          style={{
            appearance: 'none',
            WebkitAppearance: 'none',
            paddingRight: 36,
            cursor: 'pointer',
            color: value
              ? 'var(--color-text-primary)'
              : 'var(--color-text-placeholder, var(--color-text-tertiary))',
          }}
          onFocus={(e) => {
            e.currentTarget.style.borderColor = 'var(--color-border-brand-solid, #46afb8)';
            e.currentTarget.style.boxShadow = '0 0 0 4px var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))';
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
          className="ui-text-field__icon"
          style={{ left: 'auto', right: 12, color: 'var(--color-fg-tertiary)' }}
        >
          <ChevronDownIcon />
        </span>
      </div>
      {hint ? <span className="ui-text-field__hint">{hint}</span> : null}
    </div>
  );
};
