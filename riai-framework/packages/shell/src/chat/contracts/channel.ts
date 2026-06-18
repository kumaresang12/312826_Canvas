import type { EventChannel } from '@riai/canvas-contracts';

/**
 * Concrete implementation of the generic {@link EventChannel} seam.
 *
 * Lives in the shell (runtime) rather than in `@riai/canvas-contracts` (which
 * stays types-only). The chat feature uses it to wire the chat brain
 * (publisher) to the journey brain (subscriber) without the two importing each
 * other — the typed replacement for the legacy `window` CustomEvent bus.
 */
export function createEventChannel<E>(): EventChannel<E> {
  const handlers = new Set<(event: E) => void>();
  return {
    publish(event) {
      // copy first so a handler unsubscribing mid-dispatch is safe
      for (const handler of [...handlers]) handler(event);
    },
    subscribe(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
  };
}
