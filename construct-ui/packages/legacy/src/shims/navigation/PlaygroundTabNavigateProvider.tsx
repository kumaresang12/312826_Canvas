/**
 * Construct-ui-only fix for legacy navigations to bare `/playground` and for
 * stale JourneyPage / AMS REPLACE races that reopen the previous ServiceNow tab.
 *
 * Mount inside BrowserRouter (see App.tsx) so it covers LegacyApp + CanvasPage.
 *
 * Uses React Router's `UNSAFE_NavigationContext` to wrap `navigator.push/replace`.
 * Migration path: remove this provider once JourneyPage stops REPLACE-navigating
 * to bare `/playground` (session id only in state) and AMS consume navigations
 * no longer race with shell tabs.
 */
import React, { useContext, useMemo, useRef, type ReactNode } from 'react';
import {
  UNSAFE_NavigationContext as NavigationContext,
  useLocation,
  type Navigator,
  type To,
} from 'react-router-dom';

import {
  pathnameOf,
  rewritePlaygroundNavigate,
  shouldDropStalePlaygroundNavigation,
} from './rewritePlaygroundNavigate';
import { shouldReplacePlaygroundCommit } from './playgroundNavCommit';
import { isDraftChatIntentActive } from './draftChatIntent';

export function PlaygroundTabNavigateProvider({ children }: { children: ReactNode }) {
  const ctx = useContext(NavigationContext);
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const value = useMemo(() => {
    const { navigator } = ctx;

    const commit = (to: To, state: unknown, opts: unknown, rewrittenPreferReplace: boolean) => {
      const nextPath = pathnameOf(to);
      // JourneyPage often REPLACE→bare `/playground` which we rewrite back to the
      // current `/playground/:id`. Forcing PUSH onto the same path churns history,
      // flips useTabManager into PUSH mode, and can leave the outlet blank.
      // Stay on the same path → REPLACE (update state only).
      // Navigator opts are typed inconsistently across RR versions (often unknown).
      // NavLink draft opens pass openDraftChatTab in state — count as draft intent
      // so chat→/playground still PUSHes (leavingChatForDraft / useTabManager).
      const draftFromState =
        !!state &&
        typeof state === 'object' &&
        (state as { openDraftChatTab?: unknown }).openDraftChatTab === true;
      if (
        shouldReplacePlaygroundCommit({
          currentPathname: pathnameRef.current,
          nextPathname: nextPath,
          rewrittenPreferReplace,
          draftIntentActive: isDraftChatIntentActive() || draftFromState,
        })
      ) {
        navigator.replace(to, state, opts as never);
      } else {
        navigator.push(to, state, opts as never);
      }
    };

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
        commit(rewritten.to, rewritten.state, opts, rewritten.replace);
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
        // rewritten.replace is false when bare `/playground` was expanded to
        // `/playground/:id` — still prefer REPLACE when that equals the current URL.
        commit(rewritten.to, rewritten.state, opts, rewritten.replace);
      },
    };

    return { ...ctx, navigator: patched };
  }, [ctx]);

  return (
    <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>
  );
}
