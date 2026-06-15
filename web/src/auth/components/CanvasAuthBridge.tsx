import { useEffect } from 'react';

import { useAuth } from '../hooks/useAuth';

/**
 * Listens for `canvas-auth-required` from embedded micro-frontends (e.g. Enterprise
 * Memory) and delegates re-authentication to the host's BFF login flow.
 */
export function CanvasAuthBridge() {
  const { login, status } = useAuth();

  useEffect(() => {
    const onAuthRequired = () => {
      if (status === 'loading') return;
      // Re-login on 401 (covers expired session while UI still shows authenticated).
      login();
    };

    window.addEventListener('canvas-auth-required', onAuthRequired);
    return () => window.removeEventListener('canvas-auth-required', onAuthRequired);
  }, [login, status]);

  return null;
}
