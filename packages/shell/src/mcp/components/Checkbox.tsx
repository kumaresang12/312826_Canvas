import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import React from 'react';
import { FiCheck } from 'react-icons/fi';

const defaultClassName =
  'peer inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-[color-mix(in_srgb,var(--color-text-tertiary)_30%,transparent)] text-[var(--color-text-inverse)] transition-colors hover:border-[color-mix(in_srgb,var(--color-text-tertiary)_45%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary)_35%,transparent)] disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-[var(--color-text-primary)] data-[state=checked]:bg-[var(--color-text-primary)] data-[state=checked]:text-[var(--color-text-inverse)]';

export const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root ref={ref} className={className ? `${defaultClassName} ${className}` : defaultClassName} {...props}>
    <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current">
      <FiCheck className="h-3 w-3" strokeWidth={3} aria-hidden />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));

Checkbox.displayName = CheckboxPrimitive.Root.displayName;
