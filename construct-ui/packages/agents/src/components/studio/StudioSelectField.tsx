import React, { useId, useMemo } from 'react';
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
  /** Framework Select size — default `sm` matches Agent name Input (`text-sm`). */
  size?: 'sm' | 'md' | 'lg';
};

/**
 * Agent Studio select — thin wrapper around `@riai/canvas-ui` `Select`
 * so call sites keep a simple `value` / `options` / `onChange` API.
 *
 * Framework Select hardcodes `font-medium` on the value label; we normalize to
 * regular weight so dropdowns match Agent Studio `Input` size="sm".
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
  size = 'sm',
}) => {
  const scopeId = useId().replace(/:/g, '');
  const items = useMemo(
    () => options.map((option) => ({ id: option.value, label: option.label })),
    [options],
  );

  return (
    <div data-studio-select={scopeId} style={{ width: '100%' }}>
      <style>{`
        [data-studio-select="${scopeId}"] button p {
          font-weight: 400;
        }
      `}</style>
      <Select
        label={label}
        aria-label={ariaLabel ?? label}
        placeholder={placeholder}
        selectedKey={value || null}
        onSelectionChange={(key) => onChange(key == null ? '' : String(key))}
        hint={hint}
        isRequired={isRequired}
        size={size}
        items={items}
      >
        {(item) => <SelectItem id={item.id} label={item.label} />}
      </Select>
    </div>
  );
};
