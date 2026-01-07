/**
 * @reinvention-ai/canvas-web
 *
 * Web-based AI Canvas for visual collaboration and workflow design.
 * Built with React for browser-based workflow design.
 *
 * This package re-exports the shared core and adds web-specific functionality.
 *
 * @packageDocumentation
 */

// ═══════════════════════════════════════════════════════════════════════════
// Re-export shared core
// ═══════════════════════════════════════════════════════════════════════════

export * from '@reinvention-ai/canvas-core';

// ═══════════════════════════════════════════════════════════════════════════
// Web-specific exports
// ═══════════════════════════════════════════════════════════════════════════

export * from './hooks/use-canvas';
export * from './hooks/use-websocket';
export * from './api/canvas-client';

// ═══════════════════════════════════════════════════════════════════════════
// Version Information
// ═══════════════════════════════════════════════════════════════════════════

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Web';
export const PLATFORM = 'web';
