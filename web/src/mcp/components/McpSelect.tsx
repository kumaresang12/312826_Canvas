import React from 'react';

export interface McpOption {
  label?: string;
  value?: string;
  [key: string]: unknown;
}

export interface McpSelectProps {
  label?: string;
  name?: string;
  options?: McpOption[];
  value?: string;
  onChange: (label: string, value: string) => void;
  error?: string;
}

export const McpSelect: React.FC<McpSelectProps> = ({
  label = '',
  name,
  options = [],
  value = '',
  onChange,
  error,
}) => {
  const fieldLabel = label || name || '';
  const selectId = name ?? `mcp-select-${fieldLabel.replace(/\s/g, '-')}`;

  return (
    <div className="mcp-field">
      {fieldLabel && (
        <label className="mcp-field__label" htmlFor={selectId}>
          {fieldLabel}
        </label>
      )}
      <select
        id={selectId}
        className="mcp-field__select"
        value={value}
        onChange={(e) => onChange(fieldLabel, e.target.value)}
      >
        <option value="" disabled>
          Select…
        </option>
        {options.map((opt, i) => (
          <option key={i} value={String(opt?.value ?? opt?.label ?? '')}>
            {opt?.label ?? opt?.value}
          </option>
        ))}
      </select>
      {error && <span className="mcp-field__error" role="alert">{error}</span>}
    </div>
  );
};

export default McpSelect;
