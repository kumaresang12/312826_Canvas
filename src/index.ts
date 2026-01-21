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
export * from './core/canvas-state';
export * from './core/canvas-events';

// ═══════════════════════════════════════════════════════════════════════════
// Node System
// ═══════════════════════════════════════════════════════════════════════════

export * from './nodes/node-types';
export * from './nodes/node-registry';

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
export { Typography, type TypographyProps, type TypographyVariant } from './components/Typography';
export {
  TypographyExamples,
  HeroExample,
  HeadingExamples,
  BodyExamples,
  HelperExamples,
  GradientExamples,
} from './components/TypographyExamples';
export { default as EllipseLoader } from './components/EllipseLoader/EllipseLoader';
export { default as SuccessToast } from './components/SuccessToast';

// ═══════════════════════════════════════════════════════════════════════════
// Version Information
// ═══════════════════════════════════════════════════════════════════════════

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Core';
