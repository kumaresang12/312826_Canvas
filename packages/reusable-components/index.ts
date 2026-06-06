/**
 * @riai/reusable-components
 *
 * Design tokens, Tailwind preset, and reusable React components.
 */

export { Button, type ButtonProps } from './components/Button';
export { default as ChatTextArea, type ChatTextAreaProps } from './components/ChatTextArea';
export {
  default as Dropdown,
  type DropdownProps,
  type DropdownOption,
} from './components/Dropdown';
export { default as EllipseLoader } from './components/EllipseLoader/EllipseLoader';
export {
  IconButton,
  type IconButtonColor,
  type IconButtonProps,
  type IconButtonShape,
  type IconButtonSize,
  type IconButtonVariant,
} from './components/IconButton';
export { Input, type InputProps } from './components/Input';
export { default as TextArea, type TextAreaProps } from './components/TextArea';
export { default as Toast } from './components/Toast';
export { Typography, type TypographyProps, type TypographyVariant } from './components/Typography';

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Reusable Components';
