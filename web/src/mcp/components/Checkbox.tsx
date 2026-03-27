import React from 'react';
import { FiCheck } from 'react-icons/fi';

type CheckboxProps = React.InputHTMLAttributes<HTMLInputElement> & {
  className?: string;
  onCheckedChange?: (checked: boolean) => void;
};

const defaultClassName =
  'peer inline-flex h-4 w-4 shrink-0 appearance-none items-center justify-center rounded-sm border border-[color-mix(in_srgb,var(--color-text-tertiary)_30%,transparent)] text-[var(--color-text-inverse)] transition-colors hover:border-[color-mix(in_srgb,var(--color-text-tertiary)_45%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary)_35%,transparent)] disabled:cursor-not-allowed disabled:opacity-50 checked:border-[var(--color-text-primary)] checked:bg-[var(--color-text-primary)] checked:text-[var(--color-text-inverse)]';

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className = '', onCheckedChange, onChange, ...props }, ref) => {
    const handleChange: React.ChangeEventHandler<HTMLInputElement> = (event) => {
      onCheckedChange?.(event.target.checked);
      onChange?.(event);
    };

    return (
      <label className="relative inline-flex items-center">
        <input
          ref={ref}
          type="checkbox"
          className={className ? `${defaultClassName} ${className}` : defaultClassName}
          onChange={handleChange}
          {...props}
        />
        <span className="pointer-events-none absolute flex h-4 w-4 items-center justify-center text-current opacity-0 peer-checked:opacity-100">
          <FiCheck className="h-3 w-3" strokeWidth={3} aria-hidden />
        </span>
      </label>
    );
  }
);

Checkbox.displayName = 'Checkbox';
