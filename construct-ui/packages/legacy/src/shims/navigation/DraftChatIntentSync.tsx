/**
 * After AppShell consumes `openDraftChatTab` (strips it from location.state),
 * re-assert the Canvas/AppShell draft tab the same way web Sidebar does when
 * already on playground: `new-draft-chat-tab`.
 *
 * Also clears draft intent once a real session id is present.
 */
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

import {
  clearDraftChatIntent,
  isDraftChatIntentActive,
} from './draftChatIntent';

function readSessionId(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const record = state as Record<string, unknown>;
  if (typeof record.sessionId === 'string' && record.sessionId.trim()) {
    return record.sessionId.trim();
  }
  return null;
}

export function DraftChatIntentSync() {
  const location = useLocation();
  const lastReinforceKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const path = location.pathname;
    const onBarePlayground = path === '/playground';
    const sessionId = readSessionId(location.state);

    if (sessionId) {
      clearDraftChatIntent();
      lastReinforceKeyRef.current = null;
      return;
    }

    if (!isDraftChatIntentActive() || !onBarePlayground) return;

    const state = (location.state ?? {}) as { openDraftChatTab?: boolean };
    // AppShell still owns the first open while the flag is present.
    if (state.openDraftChatTab === true) return;

    const key = `${path}|${String(location.key)}`;
    if (lastReinforceKeyRef.current === key) return;
    lastReinforceKeyRef.current = key;

    window.dispatchEvent(new CustomEvent('new-draft-chat-tab'));
  }, [location.key, location.pathname, location.state]);

  return null;
}
