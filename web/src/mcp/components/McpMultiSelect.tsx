import React from "react";

import { getMcpFieldKey } from "../utils/fieldKey";

import { Checkbox } from "./Checkbox";

type McpMultiSelectOption = string | { value?: string; label: string };

export interface McpMultiSelectProps {
  label?: string;
  name?: string;
  options?: McpMultiSelectOption[];
  value?: string[];
  error?: string;
  onChange: (label: string, value: string[]) => void;
}

function getOptionValue(option: McpMultiSelectOption): string {
  return typeof option === "string"
    ? option
    : option.value ?? option.label;
}

function getOptionLabel(option: McpMultiSelectOption): string {
  return typeof option === "string" ? option : option.label;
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

  const handleToggle = (option: McpMultiSelectOption) => {
    const optionValue = getOptionValue(option);
    const next = selectedSet.has(optionValue)
      ? value.filter((v) => v !== optionValue)
      : [...value, optionValue];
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
        {options.map((opt) => {
          const optionValue = getOptionValue(opt);
          return (
            <label key={optionValue} className="mcp-field__option">
              <Checkbox
                checked={selectedSet.has(optionValue)}
                onCheckedChange={() => handleToggle(opt)}
              />
              <span className="mcp-field__option-text">{getOptionLabel(opt)}</span>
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
