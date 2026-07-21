import { useEffect } from 'react';
// Same module instance as CanvasProvider's AuthProvider (avoids duplicate AuthContext under Vite).
import { useAuth } from '@riai/canvas-shell';

/**
 * Listens for `canvas-auth-required` from embedded micro-frontends (e.g. Enterprise
 * Memory) and delegates re-authentication to the Canvas shell login flow.
 */
export function CanvasAuthBridge() {
  const { login, state } = useAuth();

  useEffect(() => {
    const onAuthRequired = () => {
      if (state === 'loading') return;
      const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      login?.(returnTo);
    };

    window.addEventListener('canvas-auth-required', onAuthRequired);
    return () => window.removeEventListener('canvas-auth-required', onAuthRequired);
  }, [login, state]);

  return null;
}
