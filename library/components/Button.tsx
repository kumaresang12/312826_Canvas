import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

/**
 * Button Component
 *
 * Reusable button component using Tailwind utilities.
 * All colors reference CSS variables from the design system.
 *
 * @example
 * <Button variant="primary" size="md">Click me</Button>
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const baseClasses =
    'font-sans font-medium rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2';

  const variantClasses = {
    primary: 'bg-primary text-text-inverse hover:bg-primary-hover focus:ring-border-focus',
    secondary: 'bg-secondary text-text-inverse hover:bg-secondary-hover focus:ring-border-focus',
    danger: 'bg-danger text-text-inverse hover:bg-danger/90 focus:ring-border-focus',
    outline:
      'border-2 border-border-default text-text-primary hover:bg-bg-muted focus:ring-border-focus',
  };

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  const classes = `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`;

  return (
    <button className={classes} {...props}>
      {children}
    </button>
  );
};

export default Button;
