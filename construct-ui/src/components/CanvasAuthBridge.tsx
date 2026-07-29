import { useEffect } from 'react';
import { useAuth } from '@riai/canvas-contracts';

/**
 * Listens for re-auth signals from embedded micro-frontends (EM, mkp-ui, …)
 * and delegates login to the Canvas shell BFF cookie flow.
 *
 * Remotes may emit either the contracts event (`auth:required` via
 * emitCanvasEvent) or the legacy DOM event `canvas-auth-required`.
 */
export function CanvasAuthBridge() {
  const { login, state } = useAuth();

  useEffect(() => {
    const onAuthRequired = () => {
      if (state === 'loading') return;
      const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      login?.(returnTo);
    };

    const events = ['canvas-auth-required', 'auth:required'] as const;
    events.forEach((name) => window.addEventListener(name, onAuthRequired));
    return () => {
      events.forEach((name) => window.removeEventListener(name, onAuthRequired));
    };
  }, [login, state]);

  return null;
}
