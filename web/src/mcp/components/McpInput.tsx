import React from "react";

export interface McpInputProps {
  label?: string;
  name?: string;
  value?: string;
  placeholder?: string;
  error?: string;
  onChange: (label: string, value: string) => void;
}

export const McpInput: React.FC<McpInputProps> = ({
  label = "",
  name,
  value = "",
  placeholder,
  error,
  onChange,
}) => {
  const fieldLabel = label || name || "";
  const inputId = name ?? `mcp-input-${fieldLabel.replace(/\s/g, "-")}`;
  const errorId = error ? `${inputId}-error` : undefined;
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
        className={`mcp-field__input${error ? " mcp-field__input--error" : ""}`}
        value={value}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        onChange={(e) => onChange(fieldLabel, e.target.value)}
      />
      {error && (
        <span id={errorId} className="mcp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
};
