import React from 'react';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'className'> {
  id?: string;
  label?: string;
  error?: string;
  success?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
  className?: string;
}

export const Input: React.FC<InputProps> = ({
  id,
  label,
  className = '',
  error,
  success,
  startIcon,
  endIcon,
  ...props
}: InputProps) => {
  const hasError = Boolean(error);
  const hasSuccess = success && !hasError;

  const baseClasses =
    'input-control min-h-spacing-xxl px-spacing-md py-spacing-sm rounded-md bg-bg-default text-body-md leading-font-line-height-body-md text-text-primary ' +
    'focus:ring-2 focus:ring-border-focus focus:ring-offset-spacing-sm transition-colors duration-150 placeholder:text-text-tertiary disabled:bg-bg-muted disabled:cursor-not-allowed';

  const stateClasses = hasError
    ? 'border border-danger focus:border-danger'
    : hasSuccess
      ? 'border border-success focus:border-success'
      : 'border border-border-default focus:border-border-focus';

  const iconClasses = `
    ${startIcon ? 'pl-spacing-xxl' : ''}
    ${endIcon ? 'pr-spacing-xxl' : ''}
  `;

  const labelClasses = 'text-left mb-spacing-xs text-caption text-text-secondary';

  const errorClasses = 'mt-spacing-xs text-caption text-danger-text';

  const successClasses = 'mt-spacing-xs text-caption text-success-text';

  const classes = `${baseClasses} ${stateClasses} ${iconClasses} ${className}`;

  return (
    <div className="flex flex-col">
      {label && (
        <label htmlFor={id} className={labelClasses}>
          {label}
        </label>
      )}

      <div className="relative">
        {startIcon && (
          <span className="absolute left-spacing-md top-1/2 -translate-y-1/2 text-text-tertiary">
            {startIcon}
          </span>
        )}

        <input id={id} className={classes} {...props} />

        {endIcon && (
          <span className="absolute right-spacing-md top-1/2 -translate-y-1/2 text-text-tertiary">
            {endIcon}
          </span>
        )}
      </div>

      {hasError && <span className={errorClasses}>{error}</span>}
      {hasSuccess && <span className={successClasses}>{success}</span>}
    </div>
  );
};

export default Input;