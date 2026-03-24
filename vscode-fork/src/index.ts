/**
 * @reinvention-ai/canvas-vscode
 *
 * VS Code fork with embedded AI Canvas for native desktop workflow design.
 * This product extends VS Code with deep Canvas integration, providing
 * a code-first workflow design experience.
 *
 * @packageDocumentation
 */

// ═══════════════════════════════════════════════════════════════════════════
// VS Code Extension API
// ═══════════════════════════════════════════════════════════════════════════

export * from './extension/activation';
export * from './extension/commands';

// ═══════════════════════════════════════════════════════════════════════════
// Canvas Integration
// ═══════════════════════════════════════════════════════════════════════════

export * from './canvas/canvas-panel';
export * from './canvas/canvas-provider';

// ═══════════════════════════════════════════════════════════════════════════
// Editor Integration
// ═══════════════════════════════════════════════════════════════════════════

export * from './editor/editor-sync';

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export * from './types';

// ═══════════════════════════════════════════════════════════════════════════
// Version Information
// ═══════════════════════════════════════════════════════════════════════════

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas VS Code';
export const PLATFORM = 'vscode';

