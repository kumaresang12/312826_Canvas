import { useCallback, useEffect } from 'react';

/**
 * Typed catalog of all framework-level canvas events.
 *
 * Open for augmentation — product layers and plugin repos can extend it
 * without touching this package:
 *
 *   declare module '@riai/canvas-contracts' {
 *     interface CanvasEventMap {
 *       'riai:tenant:scope-changed': { tenantId: string; scope: string };
 *     }
 *   }
 *
 * Naming convention:
 *   Framework events:  'auth:*'  'nav:*'  'shell:*'
 *   Product events:    'riai:*'  (declared in @riai/contracts or a local .d.ts)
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

const PREFIX = 'canvas:';

/**
 * Emit a typed canvas event. Works in any context — React components,
 * API clients, service workers. No React required.
 *
 * @example
 * emitCanvasEvent('auth:required');
 * emitCanvasEvent('riai:tenant:scope-changed', { tenantId: '123', scope: 'read' });
 */
export function emitCanvasEvent<K extends keyof CanvasEventMap>(
  event: K,
  ...args: PayloadArgs<K>
): void {
  window.dispatchEvent(
    new CustomEvent(`${PREFIX}${event}`, args.length ? { detail: args[0] } : undefined),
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
    window.addEventListener(`${PREFIX}${event}`, listener);
    return () => window.removeEventListener(`${PREFIX}${event}`, listener);
    // handler intentionally excluded — callers should memoize if needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);
}

/**
 * Returns a stable emitter function for a typed canvas event.
 * Useful when you need to pass the emitter as a prop or callback.
 *
 * @example
 * const signalAuthRequired = useEmit('auth:required');
 * signalAuthRequired();
 */
export function useEmit<K extends keyof CanvasEventMap>(event: K) {
  return useCallback(
    (...args: PayloadArgs<K>) => emitCanvasEvent(event, ...args),
    [event],
  );
}
