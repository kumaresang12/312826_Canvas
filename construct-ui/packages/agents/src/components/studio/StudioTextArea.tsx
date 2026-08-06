import React, { useState } from 'react';
import { TextField } from '@riai/canvas-ui';
import {
  fieldHintStyle,
  fieldLabelStyle,
  textAreaControlFocusStyle,
  textAreaControlStyle,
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
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ width: '100%' }}>
      <TextField
        id={fieldId}
        value={value}
        onChange={onChange}
        isRequired={isRequired}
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
        {/* Placeholder color without Tailwind utility classes */}
        <style>{`
          textarea[data-studio-textarea]::placeholder {
            color: var(--color-text-placeholder, #667085);
          }
        `}</style>
        <textarea
          id={fieldId}
          data-studio-textarea=""
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          required={isRequired}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            ...textAreaControlStyle,
            ...(focused ? textAreaControlFocusStyle : null),
            minHeight: rows * 24,
            resize: 'vertical',
          }}
        />
      </TextField>
    </div>
  );
};
