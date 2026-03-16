/**
 * @reinvention-ai/canvas-core
 *
 * Shared core library for Canvas - common types, utilities, and logic
 * used by both the web frontend and VS Code fork.
 *
 * @packageDocumentation
 */

// ═══════════════════════════════════════════════════════════════════════════
// Core Engine (shared logic)
// ═══════════════════════════════════════════════════════════════════════════

export * from './core/canvas-engine';
export * from './core/canvas-events';
export * from './core/canvas-state';

// ═══════════════════════════════════════════════════════════════════════════
// Node System
// ═══════════════════════════════════════════════════════════════════════════

export * from './nodes/node-registry';
export * from './nodes/node-types';

// ═══════════════════════════════════════════════════════════════════════════
// Connection System
// ═══════════════════════════════════════════════════════════════════════════

export * from './connections/connection-types';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export * from './types';

// ═══════════════════════════════════════════════════════════════════════════
// UI Components (Reusable React Components)
// ═══════════════════════════════════════════════════════════════════════════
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

// ═══════════════════════════════════════════════════════════════════════════
// Version Information
// ═══════════════════════════════════════════════════════════════════════════

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Core';
