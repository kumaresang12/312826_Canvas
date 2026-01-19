import React from 'react';

export type TypographyVariant =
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

export interface TypographyProps {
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
      case 'h1':
        return 'text-h1 font-bold text-text-primary';
      case 'h2':
        return 'text-h2 font-bold text-text-primary';
      case 'h3':
        return 'text-h3 font-bold text-text-primary';
      case 'h4':
        return 'text-h4 font-bold text-text-primary';
      case 'subheading':
        return 'text-subheading font-semibold text-text-primary';
      case 'body-lg':
        return 'text-body-lg font-regular text-text-secondary';
      case 'body-md':
        return 'text-body-md font-regular text-text-secondary';
      case 'body-sm':
        return 'text-body-sm font-regular text-text-secondary';
      case 'caption':
        return 'text-caption font-regular text-text-tertiary';
      case 'helper':
        return 'text-helper font-regular text-text-tertiary';
      default:
        return 'text-body-md font-regular text-text-secondary';
    }
  };

  let defaultElement: React.ElementType;
  switch (variant) {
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
