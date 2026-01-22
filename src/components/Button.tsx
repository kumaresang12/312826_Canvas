import React from 'react';

// Types
/**
 * Visual style variants for the Button component.
 *
 * - `primary`: Main call-to-action styling.
 * - `secondary`: Subtle, less prominent styling.
 * - `gradient`: Gradient background, optionally customized via `gradientColors`.
 * - `danger`: Emphasized styling for destructive or critical actions.
 * - `outlined`: Minimal styling with an outlined border.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'gradient' | 'danger' | 'outlined';
/**
 * Preset size options for the Button component.
 *
 * - `sm`: Compact button for dense layouts.
 * - `md`: Default, balanced size.
 * - `lg`: Large button for high-visibility actions.
 */
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  size?: ButtonSize;
  icon?: string | React.ReactNode;
  gradientColors?: [string, string];
  className?: string;
  id?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

// Constants
const DEFAULT_GRADIENT_COLORS: [string, string] = ['#46AFB8', '#D9A439'];

const BASE_CLASSES =
  'btn group inline-flex items-center justify-center rounded-md font-medium transition-all duration-200 outline-none gap-2';

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'btn--sm text-sm px-3 py-1.5',
  md: 'btn--md text-base px-4 py-2',
  lg: 'btn--lg text-lg px-6 py-2',
} as const;

const DISABLED_CLASSES =
  'btn--disabled bg-gray-400 text-gray-600 cursor-not-allowed opacity-60 disabled:hover:bg-gray-400 disabled:hover:shadow-none disabled:active:scale-100 disabled:active:contrast-100';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'btn--primary bg-primary text-text-inverse hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-border-focus active:bg-primary-hover active:scale-[0.98] disabled:hover:bg-primary disabled:active:scale-100',
  secondary:
    'btn--secondary bg-gray-200 text-gray-800 hover:bg-gray-300 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-400 active:bg-gray-400 active:scale-[0.98] disabled:hover:bg-gray-200 disabled:active:scale-100',
  gradient:
    'btn--gradient text-text-inverse shadow-md hover:shadow-lg hover:contrast-[1.1] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-border-focus active:contrast-[0.95] active:scale-[0.98] disabled:hover:shadow-md disabled:hover:contrast-100 disabled:active:contrast-100 disabled:active:scale-100',
  danger:
    'btn--danger bg-danger text-white hover:bg-red-600 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-500 active:bg-red-700 active:scale-[0.98] disabled:hover:bg-danger disabled:active:scale-100',
  outlined:
    'btn--outlined bg-transparent border-2 border-primary text-primary hover:bg-primary hover:text-text-inverse focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-border-focus active:bg-primary active:text-text-inverse active:scale-[0.98] disabled:hover:bg-transparent disabled:hover:text-primary disabled:active:scale-100 disabled:opacity-60',
} as const;

/**
 * Button Component
 * Supports primary, secondary, gradient, danger, and outlined variants with icon support.
 * @example
 * <Button variant="primary" size="md">Click me</Button>
 * <Button variant="gradient" gradientColors={['#46AFB8', '#D9A439']} icon="🚀">
 *   Gradient Button
 * </Button>
 */
export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  disabled = false,
  onClick,
  type = 'button',
  size = 'md',
  icon,
  gradientColors = DEFAULT_GRADIENT_COLORS,
  className,
  id,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}) => {
  // Compute variant classes
  const variantClasses = disabled ? DISABLED_CLASSES : VARIANT_CLASSES[variant];

  // Compute size classes
  const sizeClasses = SIZE_CLASSES[size];

  // Combine all classes using template literal
  const buttonClassName =
    `${BASE_CLASSES} ${variantClasses} ${sizeClasses} ${className || ''}`.trim();
  // Compute dynamic styles for gradient variant
  const dynamicStyle: React.CSSProperties =
    variant === 'gradient' && !disabled
      ? ({
          '--btn-gradient': `linear-gradient(to right, ${gradientColors[0]}, ${gradientColors[1]})`,
          background: 'var(--btn-gradient)',
        } as React.CSSProperties)
      : {};

  // Compute icon className using template literal
  const iconClassName = `btn__icon transition-transform duration-300 flex items-center ${
    variant === 'gradient' && !disabled ? 'group-hover:translate-x-1' : ''
  }`.trim();

  // Handle click with disabled check
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled && onClick) {
      onClick(event);
    }
  };

  return (
    <button
      type={type}
      id={id}
      className={buttonClassName}
      disabled={disabled}
      onClick={handleClick}
      style={dynamicStyle}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-disabled={disabled}
    >
      {children}
      {icon && <span className={iconClassName}>{icon}</span>}
    </button>
  );
};

export default Button;
