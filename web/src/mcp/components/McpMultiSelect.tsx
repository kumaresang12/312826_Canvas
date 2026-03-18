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

  const handleToggle = (option: string) => {
    const next = selectedSet.has(option)
      ? value.filter((v) => v !== option)
      : [...value, option];
    onChange(fieldLabel, next);
  };

  return (
    <fieldset className="mock-form-client__fieldset">
      {fieldLabel && <legend className="mock-form-client__legend">{fieldLabel}</legend>}
      <div className="mock-form-client__checkbox-group">
        {options.map((opt) => (
          <label key={opt} className="mock-form-client__checkbox-label">
            <input
              type="checkbox"
              className="mock-form-client__checkbox"
              checked={selectedSet.has(opt)}
              onChange={() => handleToggle(opt)}
            />
            <span className="mock-form-client__checkbox-text">{opt}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
