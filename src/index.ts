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
export { Input, type InputProps } from './components/Input';
export { Typography, type TypographyProps, type TypographyVariant } from './components/Typography';

export { default as EllipseLoader } from './components/EllipseLoader/EllipseLoader';
export { default as SuccessToast } from './components/SuccessToast';
export { Typography } from './components/Typography';
export type { TypographyProps, TypographyVariant } from './components/Typography';
// ═══════════════════════════════════════════════════════════════════════════
// Version Information
// ═══════════════════════════════════════════════════════════════════════════

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Core';
