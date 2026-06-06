import React from "react";

import { getMcpFieldKey } from "../utils/fieldKey";

export interface McpInputProps {
  label?: string;
  name?: string;
  value?: string;
  placeholder?: string;
  error?: string;
  type?: "text" | "password";
  onChange: (label: string, value: string) => void;
}

export const McpInput: React.FC<McpInputProps> = ({
  label = "",
  name,
  value = "",
  placeholder,
  error,
  type = "text",
  onChange,
}) => {
  const fieldKey = getMcpFieldKey({ label, name });
  const fieldLabel = fieldKey;
  const inputId = fieldKey
    ? `mcp-input-${fieldKey.replace(/\s/g, "-")}`
    : "mcp-input";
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
        type={type}
        className={`mcp-field__input${error ? " mcp-field__input--error" : ""}`}
        value={value}
        placeholder={placeholder}
        autoComplete={type === "password" ? "new-password" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        onChange={(e) => onChange(fieldKey, e.target.value)}
      />
      {error && (
        <span id={errorId} className="mcp-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
};
