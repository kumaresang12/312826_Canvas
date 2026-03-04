import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Size variants for the TextArea component.
 */
export type TextAreaSize = 'sm' | 'md' | 'lg';

/**
 * Visual style variants for the TextArea component.
 */
export type TextAreaVariant = 'outlined' | 'filled' | 'minimal';

export interface TextAreaProps extends Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  'size'
> {
  /**
   * Size variant of the textarea
   * @default 'md'
   */
  size?: TextAreaSize;

  /**
   * Visual style variant
   * @default 'outlined'
   */
  variant?: TextAreaVariant;

  /**
   * Whether the textarea should auto-resize based on content
   * @default false
   */
  autoResize?: boolean;

  /**
   * Minimum height in pixels
   * @default undefined
   */
  minHeight?: number;

  /**
   * Maximum height in pixels
   * @default undefined
   */
  maxHeight?: number;

  /**
   * Label text for the textarea
   */
  label?: string;

  /**
   * Helper text shown below the textarea
   */
  helperText?: string;

  /**
   * Error message to display
   */
  error?: string;

  /**
   * Whether the textarea has an error state
   * @default false
   */
  hasError?: boolean;

  /**
   * Whether the textarea is required
   * @default false
   */
  required?: boolean;

  /**
   * Custom class name for the container
   */
  containerClassName?: string;

  /**
   * Callback when textarea value changes with cursor position
   */
  onValueChange?: (value: string, cursorPosition: number) => void;

  /**
   * Whether to show container wrapper (label, helper text)
   * @default true
   */
  showContainer?: boolean;
}

const TextArea = React.forwardRef<HTMLTextAreaElement, TextAreaProps>(
  (
    {
      size = 'md',
      variant = 'outlined',
      autoResize = false,
      minHeight,
      maxHeight,
      label,
      helperText,
      error,
      hasError = false,
      required = false,
      containerClassName = '',
      className = '',
      value,
      onChange,
      onValueChange,
      disabled = false,
      rows = 3,
      showContainer = true,
      ...props
    },
    ref
  ) => {
    const internalRef = useRef<HTMLTextAreaElement>(null);
    const textareaRef = (ref as React.RefObject<HTMLTextAreaElement>) || internalRef;
    const [internalValue, setInternalValue] = useState(value || '');
    /** When autoResize + maxHeight cap the height, store it so the style object includes height and scrollbar appears */
    const [heightPx, setHeightPx] = useState<number | undefined>(undefined);

    // Size styles - only applied if not minimal
    const sizeStyles: Record<TextAreaSize, string> = {
      sm: 'text-sm px-3 py-2',
      md: 'text-base px-4 py-2.5',
      lg: 'text-lg px-5 py-3',
    };

    // Variant styles
    const variantStyles: Record<TextAreaVariant, string> = {
      outlined: 'border border-border-light bg-white rounded-lg',
      filled: 'border-0 bg-bg-secondary rounded-lg',
      minimal: 'border-0 bg-transparent p-0 outline-none',
    };

    // State styles - only for non-minimal variants
    const stateStyles =
      variant !== 'minimal'
        ? hasError || error
          ? 'border-status-danger focus:ring-status-danger focus:border-status-danger'
          : 'focus:ring-accent-teal focus:border-accent-teal'
        : '';

    const baseStyles = `
      w-full
      text-text-primary
      placeholder:text-text-tertiary
      transition-all
      duration-200
      resize-none
      focus:outline-none
      disabled:opacity-50
      disabled:cursor-not-allowed
      ${maxHeight ? 'overflow-y-auto' : 'overflow-hidden'}
      ${variant !== 'minimal' ? sizeStyles[size] : ''}
      ${variantStyles[variant]}
      ${variant !== 'minimal' ? 'focus:ring-2 focus:ring-offset-0' : ''}
      ${!disabled ? stateStyles : ''}
      ${className}
    `;

    // Auto-resize logic: cap at maxHeight and store in state so React style includes height (scrollbar shows)
    const handleResize = useCallback(() => {
      if (autoResize && textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        const scrollHeight = textareaRef.current.scrollHeight;

        let newHeight = scrollHeight;

        if (maxHeight && scrollHeight > maxHeight) {
          newHeight = maxHeight;
        }

        if (minHeight && scrollHeight < minHeight) {
          newHeight = minHeight;
        }

        textareaRef.current.style.height = `${newHeight}px`;
        setHeightPx(newHeight);
      }
    }, [autoResize, minHeight, maxHeight]);

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      const cursorPosition = e.target.selectionStart;

      setInternalValue(newValue);

      if (onChange) {
        onChange(e);
      }

      if (onValueChange) {
        onValueChange(newValue, cursorPosition);
      }

      if (autoResize) {
        requestAnimationFrame(() => {
          handleResize();
          // Restore cursor position if needed
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(cursorPosition, cursorPosition);
          }
        });
      }
    };

    useEffect(() => {
      if (autoResize) {
        handleResize();
      }
    }, [autoResize, value, handleResize]);

    useEffect(() => {
      setInternalValue(value || '');
    }, [value]);

    const textarea = (
      <textarea
        ref={textareaRef}
        value={value !== undefined ? value : internalValue}
        onChange={handleChange}
        disabled={disabled}
        rows={rows}
        className={baseStyles.trim()}
        style={{
          minHeight: minHeight ? `${minHeight}px` : undefined,
          maxHeight: maxHeight ? `${maxHeight}px` : undefined,
          height: heightPx !== undefined ? `${heightPx}px` : undefined,
          overflowY: maxHeight ? 'auto' : undefined,
        }}
        {...props}
      />
    );

    // If minimal variant or showContainer is false, return just the textarea
    if (!showContainer || variant === 'minimal') {
      return textarea;
    }

    return (
      <div className={`w-full ${containerClassName}`}>
        {label && (
          <label className="block text-sm font-medium text-text-primary mb-2">
            {label}
            {required && <span className="text-status-danger ml-1">*</span>}
          </label>
        )}

        {textarea}

        {(helperText || error) && (
          <p
            className={`mt-2 text-sm ${
              error || hasError ? 'text-status-danger' : 'text-text-secondary'
            }`}
          >
            {error || helperText}
          </p>
        )}
      </div>
    );
  }
);

TextArea.displayName = 'TextArea';

export default TextArea;
