import { useEffect, useRef } from 'react';

/**
 * Idle session manager — logs the user out after a period of inactivity.
 * Ported (simplified) from web/src/auth/hooks/useIdleSessionManager.ts.
 *
 * The RIAI original also does proactive refresh-token renewal tied to token
 * expiry timestamps; that requires BFF refresh + expiry persistence which isn't
 * wired into the canvas-framework shell yet, so this is a clean debounced idle timeout. When the BFF
 * refresh flow lands, the proactive-refresh branch can be reintroduced here.
 *
 * SSR/test-safe: no-ops when there is no window.
 */

/** 30 minutes of inactivity before the session is ended. */
export const DEFAULT_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

const ACTIVITY_EVENTS = [
  'mousedown',
  'mousemove',
  'keydown',
  'touchstart',
  'scroll',
  'click',
] as const;

export interface IdleSessionOptions {
  /** Only track while authenticated. */
  isAuthenticated: boolean;
  /** Called once when the idle timeout elapses (e.g. logout). */
  onTimeout: () => void;
  /** Idle threshold in ms (default 30 minutes). */
  timeoutMs?: number;
}

export function useIdleSessionManager({
  isAuthenticated,
  onTimeout,
  timeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
}: IdleSessionOptions): void {
  // Keep the latest callback without resubscribing listeners every render.
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => onTimeoutRef.current(), timeoutMs);
    };

    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, reset, { passive: true }));
    reset();

    return () => {
      clearTimeout(timer);
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, reset));
    };
  }, [isAuthenticated, timeoutMs]);
}
