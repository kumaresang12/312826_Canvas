import React from 'react';

export interface McpMultiSelectProps {
  label?: string;
  name?: string;
  options?: string[];
  value?: string[];
  onChange: (label: string, value: string[]) => void;
}

export const McpMultiSelect: React.FC<McpMultiSelectProps> = ({
  label = '',
  name,
  options = [],
  value = [],
  onChange,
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
            <input
              type="checkbox"
              className="mcp-field__checkbox"
              checked={selectedSet.has(opt)}
              onChange={() => handleToggle(opt)}
            />
            <span className="mcp-field__option-text">{opt}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
