import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  success?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  className = '',
  error,
  success,
  startIcon,
  endIcon,
  ...props
}) => {
  const hasError = Boolean(error);
  const hasSuccess = success && !hasError;

  const baseClasses =
    'input-control w-94.75 h-12 px-3.5 py-3.75 rounded-lg bg-bg-default text-[16px] leading-5.25 text-text-primary tracking-[-0.01em] ' +
    'outline-none transition-colors duration-150 placeholder:text-text-tertiary disabled:bg-bg-muted disabled:cursor-not-allowed';

  const stateClasses = hasError
    ? 'border border-danger focus:border-danger'
    : hasSuccess
      ? 'border border-success focus:border-success'
      : 'border border-border-default focus:border-border-focus';

  const iconClasses = `
    ${startIcon ? 'pl-[40px]' : ''}
    ${endIcon ? 'pr-[40px]' : ''}
  `;

  const labelClasses = 'mb-1 text-[12px] font-medium text-text-secondary';

  const errorClasses = 'mt-1 text-xs text-danger-text';

  const successClasses = 'mt-1 text-[12px] text-success-text';

  const classes = `${baseClasses} ${stateClasses} ${iconClasses} ${className}`;

  return (
    <div className="flex flex-col">
      {label && <label className={labelClasses}>{label}</label>}

      <div className="relative">
        {startIcon && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary">
            {startIcon}
          </span>
        )}

        <input className={classes} {...props} />

        {endIcon && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary">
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
