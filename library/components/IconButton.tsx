import React from 'react';
import type { IconType } from 'react-icons';

/**
 * Size variants for the IconButton component.
 *
 * - `xs`: Extra small (16px)
 * - `sm`: Small (20px)
 * - `md`: Medium (24px) - default
 * - `lg`: Large (32px)
 * - `xl`: Extra large (40px)
 */
export type IconButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/**
 * Visual style variants for the IconButton component.
 *
 * - `default`: Transparent background, subtle hover
 * - `filled`: Solid background color
 * - `outlined`: Border with transparent background
 * - `ghost`: No background, visible only on hover
 * - `minimal`: No background, no hover effect (for decorative icons)
 */
export type IconButtonVariant = 'default' | 'filled' | 'outlined' | 'ghost' | 'minimal';

/**
 * Color variants for the IconButton component.
 *
 * - `default`: Neutral gray
 * - `primary`: Primary brand color
 * - `secondary`: Secondary brand color
 * - `success`: Green/success state
 * - `warning`: Yellow/warning state
 * - `danger`: Red/danger state
 * - `info`: Blue/info state
 */
export type IconButtonColor =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

/**
 * Shape variants for the IconButton component.
 *
 * - `square`: Square corners
 * - `rounded`: Slightly rounded corners (default)
 * - `circle`: Fully circular (for icon-only buttons)
 */
export type IconButtonShape = 'square' | 'rounded' | 'circle';

export interface IconButtonProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  /**
   * The icon component from react-icons (e.g., MdSearch, MdHome)
   * Must be a valid IconType from react-icons
   */
  icon: IconType;

  /**
   * Accessible label for the button (required for accessibility)
   * This will be used as aria-label
   */
  'aria-label': string;

  /**
   * Size variant of the button
   * @default 'md'
   */
  size?: IconButtonSize;

  /**
   * Visual style variant
   * @default 'default'
   */
  variant?: IconButtonVariant;

  /**
   * Color variant
   * @default 'default'
   */
  color?: IconButtonColor;

  /**
   * Shape variant
   * @default 'rounded'
   */
  shape?: IconButtonShape;

  /**
   * Whether the button is disabled
   * @default false
   */
  disabled?: boolean;

  /**
   * Whether the button is in loading state
   * When true, shows a spinner and disables interaction
   * @default false
   */
  loading?: boolean;

  /**
   * Whether the button is in active/pressed state
   * @default false
   */
  active?: boolean;

  /**
   * Tooltip text to display on hover
   * If provided, will be used as aria-label and title
   */
  tooltip?: string;

  /**
   * Custom icon size override (in pixels)
   * If not provided, icon size is determined by the button size
   */
  iconSize?: number;

  /**
   * Custom className to add to the button
   */
  className?: string;

  /**
   * Click handler
   */
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => void;

  /**
   * Additional ARIA attributes
   */
  'aria-describedby'?: string;
  'aria-expanded'?: boolean;
  'aria-haspopup'?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog';
  'aria-controls'?: string;
  'aria-pressed'?: boolean;
}

// Constants
const SIZE_CLASSES: Record<IconButtonSize, { button: string; icon: string }> = {
  xs: {
    button: 'w-4 h-4 min-w-[16px] min-h-[16px]',
    icon: 'text-base', // 16px
  },
  sm: {
    button: 'w-5 h-5 min-w-[20px] min-h-[20px]',
    icon: 'text-lg', // 20px
  },
  md: {
    button: 'w-6 h-6 min-w-[24px] min-h-[24px]',
    icon: 'text-xl', // 24px
  },
  lg: {
    button: 'w-8 h-8 min-w-[32px] min-h-[32px]',
    icon: 'text-2xl', // 32px
  },
  xl: {
    button: 'w-10 h-10 min-w-[40px] min-h-[40px]',
    icon: 'text-3xl', // 40px
  },
};

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  default: 'bg-transparent hover:bg-gray-100 active:bg-gray-200',
  filled: 'bg-gray-200 hover:bg-gray-300 active:bg-gray-400',
  outlined:
    'bg-transparent border border-gray-300 hover:border-gray-400 hover:bg-gray-50 active:bg-gray-100',
  ghost: 'bg-transparent hover:bg-gray-100 active:bg-gray-200',
  minimal: 'bg-transparent',
};

const COLOR_CLASSES: Record<IconButtonColor, { text: string; bg?: string; border?: string }> = {
  default: {
    text: 'text-gray-700',
    bg: 'hover:bg-gray-100 active:bg-gray-200',
  },
  primary: {
    text: 'text-blue-600',
    bg: 'hover:bg-blue-50 active:bg-blue-100',
  },
  secondary: {
    text: 'text-gray-600',
    bg: 'hover:bg-gray-50 active:bg-gray-100',
  },
  success: {
    text: 'text-green-600',
    bg: 'hover:bg-green-50 active:bg-green-100',
  },
  warning: {
    text: 'text-yellow-600',
    bg: 'hover:bg-yellow-50 active:bg-yellow-100',
  },
  danger: {
    text: 'text-red-600',
    bg: 'hover:bg-red-50 active:bg-red-100',
  },
  info: {
    text: 'text-blue-500',
    bg: 'hover:bg-blue-50 active:bg-blue-100',
  },
};

const SHAPE_CLASSES: Record<IconButtonShape, string> = {
  square: 'rounded-none',
  rounded: 'rounded-md',
  circle: 'rounded-full',
};

const DISABLED_CLASSES = 'opacity-50 cursor-not-allowed pointer-events-none';
const LOADING_CLASSES = 'cursor-wait pointer-events-none';
const ACTIVE_CLASSES = 'ring-2 ring-offset-1 ring-gray-400';

const BASE_CLASSES =
  'inline-flex items-center justify-center transition-all duration-200 outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 focus:ring-opacity-50';

/**
 * IconButton Component
 *
 * A reusable, accessible button component that wraps react-icons in a semantic button element.
 * Provides consistent styling, accessibility features, and interaction patterns.
 *
 * @example
 * ```tsx
 * import { IconButton } from '@reinvention-ai/canvas-core';
 * import { MdSearch } from 'react-icons/md';
 *
 * <IconButton
 *   icon={MdSearch}
 *   aria-label="Search"
 *   size="md"
 *   variant="default"
 *   onClick={handleSearch}
 * />
 * ```
 *
 * @example With tooltip
 * ```tsx
 * <IconButton
 *   icon={MdSettings}
 *   aria-label="Settings"
 *   tooltip="Open settings"
 *   variant="ghost"
 * />
 * ```
 *
 * @example Loading state
 * ```tsx
 * <IconButton
 *   icon={MdSave}
 *   aria-label="Save"
 *   loading={isSaving}
 *   disabled={isSaving}
 * />
 * ```
 */
export const IconButton: React.FC<IconButtonProps> = ({
  icon: Icon,
  size = 'md',
  variant = 'default',
  color = 'default',
  shape = 'rounded',
  disabled = false,
  loading = false,
  active = false,
  tooltip,
  iconSize,
  className = '',
  onClick,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-expanded': ariaExpanded,
  'aria-haspopup': ariaHasPopup,
  'aria-controls': ariaControls,
  'aria-pressed': ariaPressed,
  ...restProps
}) => {
  // Validate required props
  if (!ariaLabel && !tooltip) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('IconButton: aria-label or tooltip is required for accessibility.');
    } else {
      // In production, optionally log a warning or do nothing
      console.warn('IconButton: aria-label or tooltip is required for accessibility.');
    }
  }

  // Use tooltip as aria-label if provided
  const effectiveAriaLabel = tooltip || ariaLabel;

  // Build className
  const sizeClasses = SIZE_CLASSES[size];
  const variantClasses = VARIANT_CLASSES[variant];
  const colorClasses = COLOR_CLASSES[color];
  const shapeClasses = SHAPE_CLASSES[shape];

  const classes = [
    BASE_CLASSES,
    sizeClasses.button,
    variantClasses,
    colorClasses.text,
    colorClasses.bg,
    shapeClasses,
    disabled && DISABLED_CLASSES,
    loading && LOADING_CLASSES,
    active && ACTIVE_CLASSES,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  // Calculate icon size
  const effectiveIconSize =
    iconSize ||
    (size === 'xs' ? 16 : size === 'sm' ? 20 : size === 'md' ? 24 : size === 'lg' ? 32 : 40);

  // Handle click with loading/disabled check
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || loading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };

  // Determine aria-pressed value
  const effectiveAriaPressed = ariaPressed !== undefined ? ariaPressed : active ? true : undefined;

  return (
    <button
      type="button"
      className={classes}
      disabled={disabled || loading}
      aria-label={effectiveAriaLabel}
      aria-describedby={ariaDescribedBy}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
      aria-controls={ariaControls}
      aria-pressed={effectiveAriaPressed}
      title={tooltip}
      onClick={handleClick}
      {...restProps}
    >
      {loading ? (
        <svg
          className="animate-spin"
          width={effectiveIconSize}
          height={effectiveIconSize}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      ) : (
        <Icon size={effectiveIconSize} className={sizeClasses.icon} aria-hidden="true" />
      )}
    </button>
  );
};

export default IconButton;
