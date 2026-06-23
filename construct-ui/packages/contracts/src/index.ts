// Re-export everything from @riai/canvas-contracts so consumers can use
// @riai/contracts as a drop-in replacement for @riai/canvas-contracts.
export * from '@riai/canvas-contracts';

// Side-effect import — ensures the CanvasEventMap augmentation in
// events.ts is applied whenever @riai/contracts is imported.
import './events';
