/**
 * ServiceNow/AMS chats are remembered so shell tabs (pathname-only) can reopen
 * them with AMS intent. Also used when leaving AMS: Canvas keeps the AMS doc
 * tab selected, and its tab-lead sync forever blocks a normal journey tab for
 * the next chat (empty "Start your reinvention journey") unless we dispatch
 * `open-chat-tab` first.
 */

const AMS_CHAT_IDS_KEY = 'riai-ams-chat-ids';

function readAmsChatIds(): Set<string> {
  try {
    const raw = sessionStorage.getItem(AMS_CHAT_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeAmsChatIds(ids: Set<string>): void {
  try {
    sessionStorage.setItem(AMS_CHAT_IDS_KEY, JSON.stringify([...ids]));
  } catch {
    // ignore quota / private mode
  }
}

/** Remember that this chat id was opened as ServiceNow/AMS (shell tabs only store pathname). */
export function markAmsChatId(chatId: string): void {
  if (!chatId) return;
  const next = readAmsChatIds();
  next.add(chatId);
  writeAmsChatIds(next);
}

export function isMarkedAmsChatId(chatId: string): boolean {
  return Boolean(chatId) && readAmsChatIds().has(chatId);
}

export function playgroundChatIdFromPath(pathname: string | undefined | null): string | null {
  if (!pathname) return null;
  const match = pathname.match(/^\/playground\/([a-f0-9-]+)/i);
  return match?.[1] ?? null;
}

/**
 * When the current playground tab is a ServiceNow/AMS chat, tell Canvas to
 * select a normal chat doc tab for `chatId` before/with navigation. Without
 * this, Canvas's AMS tab-lead sync (`tabLeadChatId !== activeChatSessionId` →
 * push AMS session + return) never creates a journey tab for collab/recent.
 */
export function syncCanvasDocTabWhenLeavingAms(
  previousPathname: string | undefined | null,
  chatId: string,
  chatTitle?: string,
): void {
  if (!chatId || typeof window === 'undefined') return;

  const previousId = playgroundChatIdFromPath(previousPathname);
  if (!previousId || previousId === chatId) return;
  if (!isMarkedAmsChatId(previousId)) return;

  window.dispatchEvent(
    new CustomEvent('open-chat-tab', {
      detail: {
        tabId: `chat-${chatId}`,
        chatSessionId: chatId,
        chatTitle,
      },
    }),
  );
}
