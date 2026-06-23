import { useEffect, useCallback } from 'react';

/**
 * Typed catalog of all framework-level events.
 *
 * This interface is intentionally open for augmentation — product layers
 * (e.g. @riai/contracts) and plugin repos can extend it without touching
 * this package:
 *
 *   declare module '@riai/canvas-contracts' {
 *     interface CanvasEventMap {
 *       'riai:tenant:scope-changed': { tenantId: string; scope: string };
 *     }
 *   }
 *
 * Naming convention:
 *   Framework events:  'auth:*'  'nav:*'  'shell:*'
 *   Product events:    'riai:*'  (declared in @riai/contracts)
 *   Plugin events:     '<plugin-id>:*'
 */
export interface CanvasEventMap {
  /** A plugin's API call returned 401/403. Shell should trigger logout. */
  'auth:required': void;
  /** Shell is actively logging the user out. Plugins can react (clear caches, etc.). */
  'auth:logout': void;
}

type PayloadArgs<K extends keyof CanvasEventMap> =
  CanvasEventMap[K] extends void ? [] : [detail: CanvasEventMap[K]];

const prefix = 'canvas:';

/**
 * Emit a typed canvas event. Works in any context — React components,
 * API clients, service workers. No React required.
 */
export function emitCanvasEvent<K extends keyof CanvasEventMap>(
  event: K,
  ...args: PayloadArgs<K>
): void {
  window.dispatchEvent(
    new CustomEvent(`${prefix}${event}`, args.length ? { detail: args[0] } : undefined),
  );
}

/**
 * Subscribe to a typed canvas event inside a React component.
 * Listener is automatically removed when the component unmounts.
 *
 * @example
 * useOn('auth:required', () => clearLocalState());
 * useOn('riai:tenant:scope-changed', ({ tenantId }) => refetch(tenantId));
 */
export function useOn<K extends keyof CanvasEventMap>(
  event: K,
  handler: CanvasEventMap[K] extends void ? () => void : (detail: CanvasEventMap[K]) => void,
): void {
  useEffect(() => {
    const listener = (e: Event) =>
      (handler as (d: unknown) => void)((e as CustomEvent).detail);
    window.addEventListener(`${prefix}${event}`, listener);
    return () => window.removeEventListener(`${prefix}${event}`, listener);
    // handler is intentionally excluded — callers should memoize if needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);
}

/**
 * Returns a stable emitter function for a typed canvas event.
 * Useful when you need to pass the emitter as a prop or callback.
 *
 * @example
 * const signalAuthRequired = useEmit('auth:required');
 * // ... later:
 * signalAuthRequired();
 */
export function useEmit<K extends keyof CanvasEventMap>(event: K) {
  return useCallback(
    (...args: PayloadArgs<K>) => emitCanvasEvent(event, ...args),
    [event],
  );
}
