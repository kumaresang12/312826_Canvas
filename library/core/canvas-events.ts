/**
 * Canvas Event System (shared)
 */

import type { CanvasEvent, CanvasEventType } from '../types';

export type EventHandler<T = unknown> = (event: CanvasEvent<T>) => void;

export class CanvasEventBus {
  private handlers: Map<CanvasEventType, Set<EventHandler>>;
  private allHandlers: Set<EventHandler>;

  constructor() {
    this.handlers = new Map();
    this.allHandlers = new Set();
  }

  on<T>(eventType: CanvasEventType, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set());
    }
    const handlers = this.handlers.get(eventType);
    if (handlers) {
      handlers.add(handler as EventHandler);
    }
    return () => this.off(eventType, handler);
  }

  onAll(handler: EventHandler): () => void {
    this.allHandlers.add(handler);
    return () => this.allHandlers.delete(handler);
  }

  off<T>(eventType: CanvasEventType, handler: EventHandler<T>): void {
    this.handlers.get(eventType)?.delete(handler as EventHandler);
  }

  emit<T>(eventType: CanvasEventType, payload: T): void {
    const event: CanvasEvent<T> = {
      type: eventType,
      payload,
      timestamp: new Date(),
    };
    this.handlers.get(eventType)?.forEach((handler) => handler(event));
    this.allHandlers.forEach((handler) => handler(event));
  }

  clear(): void {
    this.handlers.clear();
    this.allHandlers.clear();
  }

  getHandlerCount(eventType: CanvasEventType): number {
    return this.handlers.get(eventType)?.size ?? 0;
  }
}

export const createEventBus = (): CanvasEventBus => new CanvasEventBus();
