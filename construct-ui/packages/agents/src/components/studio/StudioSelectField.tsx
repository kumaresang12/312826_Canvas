import React, { useMemo } from 'react';
import { Select, SelectItem } from '@riai/canvas-ui';

export type StudioSelectOption = {
  value: string;
  label: string;
};

export type StudioSelectFieldProps = {
  label?: string;
  'aria-label'?: string;
  placeholder?: string;
  value: string;
  options: readonly StudioSelectOption[];
  onChange: (value: string) => void;
  hint?: string;
  isRequired?: boolean;
};

/**
 * Agent Studio select — thin wrapper around `@riai/canvas-ui` `Select`
 * so call sites keep a simple `value` / `options` / `onChange` API.
 */
export const StudioSelectField: React.FC<StudioSelectFieldProps> = ({
  label,
  'aria-label': ariaLabel,
  placeholder = 'Select…',
  value,
  options,
  onChange,
  hint,
  isRequired = false,
}) => {
  const items = useMemo(
    () => options.map((option) => ({ id: option.value, label: option.label })),
    [options],
  );

  return (
    <div style={{ width: '100%' }}>
      <Select
        label={label}
        aria-label={ariaLabel ?? label}
        placeholder={placeholder}
        selectedKey={value || null}
        onSelectionChange={(key) => onChange(key == null ? '' : String(key))}
        hint={hint}
        isRequired={isRequired}
        items={items}
      >
        {(item) => <SelectItem id={item.id} label={item.label} />}
      </Select>
    </div>
  );
};
