import React from 'react';
import { Checkbox } from './Checkbox';
export interface McpMultiSelectProps {
  label?: string;
  name?: string;
  options?: string[];
  value?: string[];
  onChange: (label: string, value: string[]) => void;
  error?: string;
}

export const McpMultiSelect: React.FC<McpMultiSelectProps> = ({
  label = '',
  name,
  options = [],
  value = [],
  onChange,
  error,
}) => {
  const fieldLabel = label || name || '';
  const selectedSet = new Set(value);
  const groupId =
    name != null && name !== ''
      ? `mcp-multiselect-${String(name).replace(/\s/g, '-')}`
      : `mcp-multiselect-${fieldLabel.replace(/\s/g, '-')}`;

  const handleToggle = (option: string) => {
    const next = selectedSet.has(option) ? value.filter((v) => v !== option) : [...value, option];
    onChange(fieldLabel, next);
  };

  return (
    <fieldset className="mcp-fieldset" aria-labelledby={fieldLabel ? groupId : undefined}>
      {fieldLabel && (
        <div id={groupId} className="mcp-field__group-heading">
          {fieldLabel}
        </div>
      )}
      <div className="mcp-field__options">
        {options.map((opt) => (
          <label key={opt} className="mcp-field__option">
            <Checkbox
              checked={selectedSet.has(opt)}
              onCheckedChange={() => handleToggle(opt)}
            />
            <span className="mcp-field__option-text">{opt}</span>
          </label>
        ))}
      </div>
      {/** Inline error message */}
      {(error ?? '') !== '' && (
        <span className="mcp-field__error" role="alert">{error}</span>
      )}
    </fieldset>
  );
};
