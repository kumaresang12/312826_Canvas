import React from 'react';

export interface McpInputProps {
  label?: string;
  name?: string;
  value?: string;
  placeholder?: string;
  onChange: (label: string, value: string) => void;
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
    <div className="mock-form-client__field">
      {fieldLabel && (
        <label className="mock-form-client__label" htmlFor={inputId}>
          {fieldLabel}
        </label>
      )}
      <input
        id={inputId}
        type="text"
        className="mock-form-client__input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(fieldLabel, e.target.value)}
      />
    </div>
  );
};
