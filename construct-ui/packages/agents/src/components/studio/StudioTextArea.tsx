import React from 'react';
import { TextField } from '@riai/canvas-ui';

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

/** Multiline field using framework TextField classnames (`ui-text-field*`).
 * Published @riai/canvas-ui TextField is single-line only; importing TextField
 * loads `text-field.css` so these classes resolve.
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

  // Keep TextField in the module graph so ui-text-field* CSS is registered.
  void TextField;

  return (
    <div className="ui-text-field" style={{ width: '100%', minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <label htmlFor={fieldId} className="ui-text-field__label">
          {label}
          {isRequired ? (
            <span aria-hidden style={{ color: 'var(--color-fg-error-primary, #d92d20)' }}>
              {' '}
              *
            </span>
          ) : null}
        </label>
        {showCount && maxLength != null ? (
          <span className="ui-text-field__hint" style={{ margin: 0 }}>
            {value.length}/{maxLength}
          </span>
        ) : null}
      </div>
      <textarea
        id={fieldId}
        className="ui-text-field__input ui-text-field__input--md"
        style={{
          height: 'auto',
          minHeight: rows * 24,
          paddingTop: 10,
          paddingBottom: 10,
          lineHeight: 1.5,
          resize: 'vertical',
        }}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        required={isRequired}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
};
