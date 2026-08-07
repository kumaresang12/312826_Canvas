import type { To } from 'react-router-dom';
import { isDraftChatIntentActive } from './draftChatIntent';

export type PlaygroundNavRewrite = {
  to: To;
  state: unknown;
  /** When false, caller must push even if the original call was replace. */
  replace: boolean;
};

/** Last chat the user explicitly opened (sidebar / favorites / tab bar / +). */
let lastUserOpenedPlaygroundChatId: string | null = null;

/** Record a user-driven playground open so stale AMS/JourneyPage navs can be filtered. */
export function noteUserOpenedPlaygroundChat(chatId: string): void {
  if (!chatId) return;
  lastUserOpenedPlaygroundChatId = chatId;
}

/** @internal Vitest-only — resets module state between cases. Not a product API. */
export function resetUserOpenedPlaygroundChatForTests(): void {
  lastUserOpenedPlaygroundChatId = null;
}

export function pathnameOf(to: To): string | null {
  if (typeof to === 'string') {
    const pathOnly = to.split('?')[0]?.split('#')[0] ?? '';
    return pathOnly || null;
  }
  if (to && typeof to === 'object' && 'pathname' in to) {
    return to.pathname ?? null;
  }
  return null;
}

export function extractPlaygroundChatId(path: string | null | undefined): string | null {
  if (!path) return null;
  const match = path.match(/^\/playground\/([a-f0-9-]+)/i);
  return match?.[1] ?? null;
}

function withPathname(to: To, pathname: string): To {
  if (typeof to === 'string') {
    const qIndex = to.indexOf('?');
    const hIndex = to.indexOf('#');
    const suffixStart =
      qIndex >= 0 && hIndex >= 0
        ? Math.min(qIndex, hIndex)
        : qIndex >= 0
          ? qIndex
          : hIndex >= 0
            ? hIndex
            : -1;
    const suffix = suffixStart >= 0 ? to.slice(suffixStart) : '';
    return `${pathname}${suffix}`;
  }
  return { ...to, pathname };
}

function asRecord(state: unknown): Record<string, unknown> | null {
  return state && typeof state === 'object' ? (state as Record<string, unknown>) : null;
}

export function readSessionId(record: Record<string, unknown> | null): string {
  if (!record) return '';
  if (typeof record.sessionId === 'string' && record.sessionId.trim()) {
    return record.sessionId.trim();
  }
  // JourneyPage AMS bootstrap REPLACE drops sessionId but keeps amsChatSessionId.
  if (typeof record.amsChatSessionId === 'string' && record.amsChatSessionId.trim()) {
    return record.amsChatSessionId.trim();
  }
  return '';
}

function hasAmsOpenIntent(record: Record<string, unknown> | null): boolean {
  return (
    record?.openAmsRemediateChat === true &&
    typeof record.amsChatSessionId === 'string' &&
    record.amsChatSessionId.trim().length > 0
  );
}

/**
 * Drop stale JourneyPage / Canvas AMS navigations that would yank the user back
 * to a previous playground chat after they already opened a different one.
 *
 * Important: do NOT drop navigations for `lastUserOpenedPlaygroundChatId` even if
 * the URL still shows the previous chat (PUSH may not have committed yet). Dropping
 * those blocked collab/recent JourneyPage REPLACE and left an empty canvas.
 */
export function shouldDropStalePlaygroundNavigation(args: {
  to: To;
  state: unknown;
  currentPathname: string;
  method: 'push' | 'replace';
}): boolean {
  const { to, state, currentPathname, method } = args;
  const currentId = extractPlaygroundChatId(currentPathname);

  const targetPath = pathnameOf(to);
  if (!targetPath) return false;

  const stateId = readSessionId(asRecord(state));
  const pathId = extractPlaygroundChatId(targetPath);
  const targetId = pathId ?? (targetPath === '/playground' ? stateId || null : null);
  if (!targetId) return false;

  // Draft New chat: drop late JourneyPage REPLACE that re-binds the chat the
  // user just left (in-flight init). First-message upgrade uses a NEW id.
  if (
    isDraftChatIntentActive() &&
    method === 'replace' &&
    lastUserOpenedPlaygroundChatId &&
    targetId === lastUserOpenedPlaygroundChatId &&
    asRecord(state)?.openDraftChatTab !== true
  ) {
    return true;
  }

  // Always allow navigations that finish opening the chat the user just clicked.
  if (lastUserOpenedPlaygroundChatId && targetId === lastUserOpenedPlaygroundChatId) {
    return false;
  }

  // Explicit PUSH to another chat id is a real user open — never drop.
  if (method === 'push' && pathId) {
    return false;
  }

  if (!currentId || targetId === currentId) return false;

  // REPLACE / bare-/playground pointing at a different (non-user-requested) session.
  return method === 'replace' || targetPath === '/playground';
}

/**
 * Legacy JourneyPage often REPLACE-navigates to bare `/playground` while keeping
 * the chat id only in location.state (or amsChatSessionId for ServiceNow).
 *
 * Rewrite to `/playground/{sessionId}` and force PUSH. Re-attach sessionId and
 * strip stale AMS flags when this navigation is a normal (non-AMS) session open.
 */
export function rewritePlaygroundNavigate(
  to: To,
  state: unknown,
  options?: { replace?: boolean },
): PlaygroundNavRewrite {
  const replace = Boolean(options?.replace);
  const pathname = pathnameOf(to);

  if (pathname !== '/playground') {
    return { to, state, replace };
  }

  const record = asRecord(state);
  const sessionId = readSessionId(record);

  if (!sessionId) {
    return { to, state, replace };
  }

  const conversationTitle =
    typeof record?.conversationTitle === 'string'
      ? record.conversationTitle.trim()
      : '';
  const existingLabel =
    typeof record?.tabLabel === 'string' ? record.tabLabel.trim() : '';
  const tabLabel = existingLabel || conversationTitle || 'Untitled';

  const nextState: Record<string, unknown> = {
    ...record,
    sessionId,
    tabLabel,
  };

  // Regular chat bootstrap must not keep leftover ServiceNow AMS intent from a
  // previous tab — that re-opens / duplicates the AMS dashboard on the next chat.
  if (!hasAmsOpenIntent(record)) {
    delete nextState.openAmsRemediateChat;
    delete nextState.amsChatSessionId;
  }

  return {
    to: withPathname(to, `/playground/${sessionId}`),
    state: nextState,
    replace: false,
  };
}
