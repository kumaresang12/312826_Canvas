/**
 * JourneyPage intentionally keeps the URL at bare `/playground` and puts the
 * session id only in location.state (see its file header). Shell tabs key on
 * pathname, so without `/playground/{id}` every chat collapses onto one tab.
 *
 * PlaygroundTabNavigateProvider rewrites navigate() calls, but some landing
 * paths still settle on bare `/playground` + sessionId (esp. deployed builds).
 * This effect is a safety net: when that shape is detected, REPLACE up to
 * `/playground/{sessionId}` so the address bar and useTabManager stay in sync.
 *
 * Skips draft "New chat" (openDraftChatTab / no sessionId).
 */
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { isDraftChatIntentActive } from './draftChatIntent';

function readSessionId(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const record = state as Record<string, unknown>;
  if (typeof record.sessionId === 'string' && record.sessionId.trim()) {
    return record.sessionId.trim();
  }
  if (typeof record.amsChatSessionId === 'string' && record.amsChatSessionId.trim()) {
    return record.amsChatSessionId.trim();
  }
  return null;
}

export function PlaygroundSessionPathSync() {
  const location = useLocation();
  const navigate = useNavigate();
  const lastSyncedRef = useRef<string | null>(null);

  useEffect(() => {
    if (location.pathname !== '/playground') {
      lastSyncedRef.current = null;
      return;
    }

    const state = (location.state ?? {}) as { openDraftChatTab?: boolean };
    if (state.openDraftChatTab === true || isDraftChatIntentActive()) return;

    const sessionId = readSessionId(location.state);
    if (!sessionId) return;

    const target = `/playground/${sessionId}`;
    if (lastSyncedRef.current === target) return;
    lastSyncedRef.current = target;

    navigate(target, { replace: true, state: location.state });
  }, [location.pathname, location.state, navigate]);

  return null;
}
