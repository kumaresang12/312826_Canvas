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
    'input-control h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-3 sm:px-[0.875rem] py-2 sm:py-[0.75rem] md:py-[0.9375rem] rounded-lg bg-bg-default text-sm sm:text-base md:text-body-md leading-[1.25rem] sm:leading-[1.3rem] md:leading-[1.3125rem] text-text-primary tracking-[-0.01em] ' +
    'focus:ring-2 focus:ring-border-focus focus:ring-offset-2 transition-colors duration-150 placeholder:text-text-tertiary disabled:bg-bg-muted disabled:cursor-not-allowed';

  const stateClasses = hasError
    ? 'border border-danger focus:border-danger'
    : hasSuccess
      ? 'border border-success focus:border-success'
      : 'border border-border-default focus:border-border-focus';

  const iconClasses = `
    ${startIcon ? 'pl-[2.5rem]' : ''}
    ${endIcon ? 'pr-[2.5rem]' : ''}
  `;

  const labelClasses =
    'mb-[0.25rem] text-xs sm:text-sm md:text-caption font-medium text-text-secondary';

  const errorClasses = 'mt-[0.25rem] text-xs sm:text-sm md:text-caption text-danger-text';

  const successClasses = 'mt-[0.25rem] text-xs sm:text-sm md:text-caption text-success-text';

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
          <span className="absolute left-[0.75rem] top-1/2 -translate-y-1/2 text-text-tertiary">
            {startIcon}
          </span>
        )}

        <input id={id} className={classes} {...props} />

        {endIcon && (
          <span className="absolute right-[0.75rem] top-1/2 -translate-y-1/2 text-text-tertiary">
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
