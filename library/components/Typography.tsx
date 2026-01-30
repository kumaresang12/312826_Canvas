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
        return 'text-hero font-extralight tracking-hero bg-hero-gradient bg-clip-text text-text-hero';
      case 'h1':
        return 'text-h1 font-light tracking-h1 text-text-primary';
      case 'h2':
        return 'text-h2 font-light text-text-secondary';
      case 'h3':
        return 'text-h3 font-medium tracking-h3 text-text-primary';
      case 'h4':
        return 'text-h4 font-bold text-text-primary';
      case 'subheading':
        return 'text-subheading font-regular tracking-subheading uppercase text-text-tertiary';
      case 'body-lg':
        return 'text-body-lg font-regular tracking-body-lg text-text-tertiary';
      case 'body-md':
        return 'text-body-md font-regular text-black';
      case 'body-sm':
        return 'text-body-sm font-regular tracking-body-sm text-text-tertiary';
      case 'caption':
        return 'text-caption font-regular text-text-caption';
      case 'helper':
        return 'text-helper font-regular text-text-tertiary opacity-50';
      default:
        return 'text-body-md font-regular text-black';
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
