import React from 'react';

export interface McpInputProps {
  label?: string;
  name?: string;
  value?: string;
  placeholder?: string;
  onChange: (label: string, value: string) => void;
  error?: string;
}

export const McpInput: React.FC<McpInputProps> = ({
  label = '',
  name,
  value = '',
  placeholder,
  onChange,
}) => {
  const fieldLabel = label || name || '';
  const inputId = name ?? `mcp-input-${fieldLabel.replace(/\s/g, '-')}`;
  return (
    <div className="mcp-field">
      {fieldLabel && (
        <label className="mcp-field__label" htmlFor={inputId}>
          {fieldLabel}
        </label>
      )}
      <input
        id={inputId}
        type="text"
        className="mcp-field__input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(fieldLabel, e.target.value)}
      />
    </div>
  );
};
