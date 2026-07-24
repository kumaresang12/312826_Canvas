/**
 * JourneyPage boots from location.state.sessionId (not the URL path).
 * construct-ui puts the id in `/playground/{sessionId}` for shell tabs, so
 * refresh / history can land on a path id with empty state → no SessionWorker
 * resume and no open-chat API cascade.
 *
 * REPLACE-fills sessionId from the path only. Does not rewrite titles (that is
 * ShellChatTitleSync + AppTabBar). Skips draft New chat.
 */
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { isDraftChatIntentActive } from './draftChatIntent';
import { extractPlaygroundChatId } from './rewritePlaygroundNavigate';

function asRecord(state: unknown): Record<string, unknown> | null {
  return state && typeof state === 'object' ? (state as Record<string, unknown>) : null;
}

function readSessionId(record: Record<string, unknown> | null): string {
  if (!record) return '';
  if (typeof record.sessionId === 'string' && record.sessionId.trim()) {
    return record.sessionId.trim();
  }
  if (typeof record.amsChatSessionId === 'string' && record.amsChatSessionId.trim()) {
    return record.amsChatSessionId.trim();
  }
  return '';
}

export function PlaygroundSessionStateSync() {
  const location = useLocation();
  const navigate = useNavigate();
  const lastSyncedIdRef = useRef<string | null>(null);

  useEffect(() => {
    const chatId = extractPlaygroundChatId(location.pathname);
    if (!chatId) {
      lastSyncedIdRef.current = null;
      return;
    }

    const record = asRecord(location.state);
    if (record?.openDraftChatTab === true || isDraftChatIntentActive()) return;

    const stateId = readSessionId(record);
    if (stateId === chatId) {
      lastSyncedIdRef.current = chatId;
      return;
    }

    if (lastSyncedIdRef.current === chatId && stateId === chatId) return;
    lastSyncedIdRef.current = chatId;

    navigate(location.pathname, {
      replace: true,
      state: {
        ...(record ?? {}),
        sessionId: chatId,
        // Path chat differs from state chat — do not keep the prior journey ids.
        ...(stateId && stateId !== chatId
          ? { journey_ids: [], journeyId: undefined }
          : !stateId
            ? { journey_ids: [], journeyId: undefined }
            : {}),
      },
    });
  }, [location.pathname, location.state, navigate]);

  return null;
}
