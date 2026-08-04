import React from 'react';
import { TextField } from '@riai/canvas-ui';
import { fieldHintStyle, fieldLabelStyle } from './studioFieldStyles';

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

/**
 * Multiline field for Agent Studio.
 *
 * canvas-ui ships a TextArea implementation under `uui/base/textarea`, but it is
 * **not** on the public package export map yet — so we compose public `TextField`
 * with a token-aligned native textarea until TextArea is exported.
 */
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
    <TextField
      id={fieldId}
      value={value}
      onChange={onChange}
      isRequired={isRequired}
      className="w-full"
      aria-label={label}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
          width: '100%',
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
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        required={isRequired}
        onChange={(e) => onChange(e.target.value)}
        className="w-full scroll-py-3 rounded-lg bg-primary px-3.5 py-3 text-md text-primary shadow-xs ring-1 ring-primary ring-inset transition duration-100 ease-linear placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand"
        style={{ minHeight: rows * 24, resize: 'vertical' }}
      />
    </TextField>
  );
};
