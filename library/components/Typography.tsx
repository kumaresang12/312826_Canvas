import React from 'react';

export type TypographyVariant =
  | 'hero'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'subheading'
  | 'body-lg'
  | 'body-md'
  | 'body-sm'
  | 'caption'
  | 'helper';

/**
 * Props for the Typography component.
 *
 * This interface extends {@link React.HTMLAttributes} for a generic
 * {@link HTMLElement}, so all standard HTML attributes (e.g. `id`, `title`,
 * `style`, event handlers, etc.) are available at the type level.
 *
 * The `className` prop is merged with a set of variant-specific utility
 * classes and applied to the rendered element. If you provide `className`,
 * it will be appended to the internally generated classes.
 *
 * The `as` prop controls which underlying element is rendered (e.g. `p`,
 * `h1`, `span`), while `variant` controls the visual style. When `as` is not
 * specified, a sensible default element is chosen based on `variant`.
 */
export interface TypographyProps extends React.HTMLAttributes<HTMLElement> {
  variant?: TypographyVariant;
  children: React.ReactNode;
  className?: string;
  as?: React.ElementType;
}

export const Typography = ({
  variant = 'body-md',
  children,
  className = '',
  as,
}: TypographyProps) => {
  const getVariantClasses = (variant: TypographyVariant) => {
    switch (variant) {
      case 'hero':
        return 'text-3xl sm:text-4xl md:text-5xl lg:text-hero font-extralight text-gradient-primary';
      case 'h1':
        return 'text-2xl sm:text-3xl md:text-4xl lg:text-h1 font-light text-text-primary';
      case 'h2':
        return 'text-xl sm:text-2xl md:text-3xl lg:text-h2 font-light text-text-secondary';
      case 'h3':
        return 'text-lg sm:text-xl md:text-2xl lg:text-h3 font-medium text-text-primary';
      case 'h4':
        return 'text-base sm:text-lg md:text-xl lg:text-h4 font-bold text-text-primary';
      case 'subheading':
        return 'text-xs sm:text-sm md:text-subheading font-normal uppercase text-text-tertiary';
      case 'body-lg':
        return 'text-sm sm:text-base md:text-body-lg font-normal text-text-tertiary';
      case 'body-md':
        return 'text-sm sm:text-base md:text-body-md font-normal text-black';
      case 'body-sm':
        return 'text-xs sm:text-sm md:text-body-sm font-normal text-text-tertiary';
      case 'caption':
        return 'text-xs sm:text-sm md:text-caption font-normal text-text-caption';
      case 'helper':
        return 'text-xs sm:text-helper font-normal text-text-tertiary opacity-50';
      default:
        return 'text-sm sm:text-base md:text-body-md font-normal text-black';
    }
  };

  let defaultElement: React.ElementType;
  switch (variant) {
    case 'hero':
      defaultElement = 'h1';
      break;
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
      defaultElement = variant;
      break;
    case 'subheading':
      defaultElement = 'h5';
      break;
    default:
      defaultElement = 'p';
      break;
  }

  const Component = as || defaultElement;

  return <Component className={`${getVariantClasses(variant)} ${className}`}>{children}</Component>;
};
