/**
 * After AppShell consumes `openDraftChatTab` (strips it from location.state),
 * re-assert the Canvas/AppShell draft tab the same way web Sidebar does when
 * already on playground: `new-draft-chat-tab` (with projectId when present).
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

function readProjectId(state: unknown): string | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const record = state as Record<string, unknown>;
  if (typeof record.projectId === 'string' && record.projectId.trim()) {
    return record.projectId.trim();
  }
  if (typeof record.project_id === 'string' && record.project_id.trim()) {
    return record.project_id.trim();
  }
  return undefined;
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

    const projectId = readProjectId(location.state);
    const key = `${path}|${String(location.key)}|${projectId ?? ''}`;
    if (lastReinforceKeyRef.current === key) return;
    lastReinforceKeyRef.current = key;

    // Web openNewDraftTabInPlayground passes projectId in the event detail so
    // Canvas/AppShell attach the draft tab to that project.
    window.dispatchEvent(
      new CustomEvent('new-draft-chat-tab', {
        detail: projectId ? { projectId, project_id: projectId } : {},
      }),
    );
  }, [location.key, location.pathname, location.state]);

  return null;
}
