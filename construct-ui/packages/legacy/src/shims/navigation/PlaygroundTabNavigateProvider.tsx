/**
 * Construct-ui-only fix for legacy navigations to bare `/playground` and for
 * stale JourneyPage / AMS REPLACE races that reopen the previous ServiceNow tab.
 *
 * Mount inside BrowserRouter (see App.tsx) so it covers LegacyApp + CanvasPage.
 */
import React, { useContext, useMemo, useRef, type ReactNode } from 'react';
import {
  UNSAFE_NavigationContext as NavigationContext,
  useLocation,
  type Navigator,
  type To,
} from 'react-router-dom';

import {
  rewritePlaygroundNavigate,
  shouldDropStalePlaygroundNavigation,
} from './rewritePlaygroundNavigate';

export function PlaygroundTabNavigateProvider({ children }: { children: ReactNode }) {
  const ctx = useContext(NavigationContext);
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const value = useMemo(() => {
    const { navigator } = ctx;

    const patched: Navigator = {
      ...navigator,
      push(to: To, state?: unknown, opts?: unknown) {
        if (
          shouldDropStalePlaygroundNavigation({
            to,
            state,
            currentPathname: pathnameRef.current,
            method: 'push',
          })
        ) {
          return;
        }
        const rewritten = rewritePlaygroundNavigate(to, state, { replace: false });
        navigator.push(rewritten.to, rewritten.state, opts as never);
      },
      replace(to: To, state?: unknown, opts?: unknown) {
        if (
          shouldDropStalePlaygroundNavigation({
            to,
            state,
            currentPathname: pathnameRef.current,
            method: 'replace',
          })
        ) {
          return;
        }
        const rewritten = rewritePlaygroundNavigate(to, state, { replace: true });
        if (rewritten.replace) {
          navigator.replace(rewritten.to, rewritten.state, opts as never);
        } else {
          navigator.push(rewritten.to, rewritten.state, opts as never);
        }
      },
    };

    return { ...ctx, navigator: patched };
  }, [ctx]);

  return (
    <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
  );
}
