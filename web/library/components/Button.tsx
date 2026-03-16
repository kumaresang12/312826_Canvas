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

export type IconPosition = 'left' | 'right';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: ButtonVariant;
  disabled?: boolean;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;
  size?: ButtonSize;
  icon?: string | React.ReactNode;
  iconPosition?: IconPosition;
  className?: string;
  id?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

const BASE_CLASSES =
  'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 outline-none';

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'text-xs sm:text-sm px-2 sm:px-3 py-1 sm:py-1.5',
  md: 'text-sm sm:text-base px-3 sm:px-4 md:px-5 py-1.5 sm:py-2',
  lg: 'text-base sm:text-lg md:text-xl px-4 sm:px-6 md:px-8 py-2 sm:py-3 md:py-4',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-text-inverse hover:bg-primary-hover focus:ring-2 focus:ring-border-focus',
  secondary: 'text-text-secondary hover:bg-bg-muted',
  gradient: 'btn-gradient focus:ring-2 focus:ring-border-focus',
  danger: 'bg-danger text-text-inverse hover:bg-danger',
  outlined: 'btn-outlined-gradient text-text-primary',
};

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  disabled = false,
  onClick,
  type = 'button',
  size = 'md',
  icon,
  iconPosition = 'right',
  className,
  id,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}) => {
  const iconElement = icon && (
    <span
      className={`transition-transform ${
        iconPosition === 'right' ? 'group-hover:translate-x-1' : 'group-hover:-translate-x-1'
      }`}
    >
      {icon}
    </span>
  );

  return (
    <button
      id={id}
      type={type}
      disabled={disabled}
      onClick={(e) => !disabled && onClick?.(e)}
      className={`
        ${BASE_CLASSES}
        ${SIZE_CLASSES[size]}
        ${VARIANT_CLASSES[variant]}
        ${disabled ? 'opacity-60 pointer-events-none' : ''}
        ${className || ''}
      `}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
    >
      {iconPosition === 'left' && iconElement}
      {children}
      {iconPosition === 'right' && iconElement}
    </button>
  );
};

export default Button;
