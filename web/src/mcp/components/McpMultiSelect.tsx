import React from "react";

import { getMcpFieldKey } from "../utils/fieldKey";

import { Checkbox } from "./Checkbox";
export interface McpMultiSelectProps {
  label?: string;
  name?: string;
  options?: string[];
  value?: string[];
  error?: string;
  onChange: (label: string, value: string[]) => void;
}

export const McpMultiSelect: React.FC<McpMultiSelectProps> = ({
  label = "",
  name,
  options = [],
  value = [],
  error,
  onChange,
}) => {
  const fieldKey = getMcpFieldKey({ label, name });
  const fieldLabel = fieldKey;
  const selectedSet = new Set(value);
  const groupId = fieldKey
    ? `mcp-multiselect-${fieldKey.replace(/\s/g, "-")}`
    : "mcp-multiselect";

  const handleToggle = (option: string) => {
    const next = selectedSet.has(option)
      ? value.filter((v) => v !== option)
      : [...value, option];
    onChange(fieldKey, next);
  };

  const errorId = error ? `${groupId}-error` : undefined;

  return (
    <fieldset
      className="mcp-fieldset"
      aria-labelledby={fieldLabel ? groupId : undefined}
      aria-describedby={errorId}
    >
      {fieldLabel && (
        <div id={groupId} className="mcp-field__group-heading">
          {fieldLabel}
        </div>
      )}
      <div className="mcp-field__options">
        {options.map((rawOpt, i) => {
          // Guard: API may send {value,label} objects despite string[] typing
          const opt = typeof rawOpt === "string" ? rawOpt : ((rawOpt as { label?: string; value?: string }).label ?? (rawOpt as { label?: string; value?: string }).value ?? "");
          return (
            <label key={opt || i} className="mcp-field__option">
              <Checkbox
                checked={selectedSet.has(opt)}
                onCheckedChange={() => handleToggle(opt)}
              />
              <span className="mcp-field__option-text">{opt}</span>
            </label>
          );
        })}
      </div>
      {error && (
        <span id={errorId} className="mcp-field__error" role="alert">
          {error}
        </span>
      )}
    </fieldset>
  );
};
