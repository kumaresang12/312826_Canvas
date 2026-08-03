// Main entry point for the RIAI chat module.
//
// The framework's Chat and ChatInput components are used directly from
// @riai/canvas-ui — they are NOT re-exported here.

export { ChatPanel } from './ChatPanel';
export { RightPanelProvider } from './RightPanelContext';
export { useRightPanel, useRightPanelStore } from './rightPanelStore';
export type { RightPanelContentProps } from './rightPanelUtils';

export * from './types';
export * from './chatTypes';

export * from './components/index';
export * from './hooks/index';
export * from './providers/index';
