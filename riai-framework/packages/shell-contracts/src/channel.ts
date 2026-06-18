/**
 * Generic typed event channel — the seam primitive.
 *
 * A tiny typed pub/sub interface that lets two features inside the shell talk
 * without importing each other. It is the clean, typed replacement for the
 * legacy app's untyped `window` CustomEvent bus.
 *
 * Types only here (this package stays runtime-free); the concrete
 * `createEventChannel` implementation lives in `@riai/canvas-shell`. The event
 * type `E` is supplied by the consumer — e.g. the chat feature specialises it
 * as `EventChannel<JourneyEvent>`.
 */
export interface EventChannel<E> {
  publish(event: E): void;
  subscribe(handler: (event: E) => void): () => void;
}
