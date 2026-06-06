/**
 * @reinvention-ai/canvas-core
 *
 * Shared core library for Canvas - engine logic, types, and node system.
 * UI components live in @riai/reusable-components.
 */

export * from './core/canvas-engine';
export * from './core/canvas-events';
export * from './core/canvas-state';

export * from './nodes/node-registry';
export * from './nodes/node-types';

export * from './connections/connection-types';

export * from './types';

export const VERSION = '0.1.0';
export const PRODUCT_NAME = 'Reinvention.AI Canvas Core';
