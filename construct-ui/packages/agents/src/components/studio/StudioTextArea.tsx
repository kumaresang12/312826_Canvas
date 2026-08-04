import React from 'react';
import {
  fieldHintStyle,
  fieldLabelStyle,
  fieldRootStyle,
  fieldTextAreaStyle,
} from './studioFieldStyles';

export type StudioTextAreaProps = {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  /** When set, shows `n/max` opposite the label (Identity description). */
  showCount?: boolean;
  isRequired?: boolean;
};

/** Multiline field styled with design tokens (canvas-ui Input is single-line). */
export const StudioTextArea: React.FC<StudioTextAreaProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  maxLength,
  showCount = false,
  isRequired = false,
}) => {
  const fieldId = id ?? `studio-textarea-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div style={fieldRootStyle}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <label htmlFor={fieldId} style={fieldLabelStyle}>
          {label}
          {isRequired ? (
            <span aria-hidden style={{ color: 'var(--color-fg-error-primary, #d92d20)' }}>
              {' '}
              *
            </span>
          ) : null}
        </label>
        {showCount && maxLength != null ? (
          <span style={{ ...fieldHintStyle, margin: 0 }}>
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
      <textarea
        id={fieldId}
        style={{ ...fieldTextAreaStyle, minHeight: rows * 24 }}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        required={isRequired}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => {
          e.currentTarget.style.borderColor = 'var(--color-border-brand-solid, #46afb8)';
          e.currentTarget.style.boxShadow =
            '0 0 0 4px var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))';
        }}
        onBlur={(e) => {
          e.currentTarget.style.borderColor = '';
          e.currentTarget.style.boxShadow = '';
        }}
      />
    </div>
  );
};
