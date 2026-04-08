/**
 * React context that exposes the single multiplexed SSE connection to the
 * component tree.  Wrap your app (or the authenticated shell) with
 * `<MultiplexedSSEProvider>` and consume via `useMultiplexedSSEContext()`.
 */
import React, { createContext, useContext } from 'react';

import {
  useMultiplexedSSE,
  type UseMultiplexedSSEReturn,
} from '../hooks/useMultiplexedSSE';

const MultiplexedSSEContext = createContext<UseMultiplexedSSEReturn | null>(null);

export function MultiplexedSSEProvider({ children }: { children: React.ReactNode }) {
  const sse = useMultiplexedSSE();
  return (
    <MultiplexedSSEContext.Provider value={sse}>{children}</MultiplexedSSEContext.Provider>
  );
}

export function useMultiplexedSSEContext(): UseMultiplexedSSEReturn {
  const ctx = useContext(MultiplexedSSEContext);
  if (!ctx) {
    throw new Error('useMultiplexedSSEContext must be used within MultiplexedSSEProvider');
  }
  return ctx;
}
