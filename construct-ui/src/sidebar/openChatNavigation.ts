import type { NavigateFunction } from 'react-router-dom';
import { noteUserOpenedPlaygroundChat } from '../../packages/legacy/src/shims/navigation/rewritePlaygroundNavigate';
import {
  markAmsChatId,
  syncCanvasDocTabWhenLeavingAms,
} from '../../packages/legacy/src/shims/navigation/amsPlaygroundChat';
import {
  clearDraftChatIntent,
  markDraftChatIntent,
} from '../../packages/legacy/src/shims/navigation/draftChatIntent';
import { useCanvasSessionStore } from '@/stores/canvasSessionStore';

export { isMarkedAmsChatId, markAmsChatId } from '../../packages/legacy/src/shims/navigation/amsPlaygroundChat';
export {
  clearDraftChatIntent,
  markDraftChatIntent,
  isDraftChatIntentActive,
} from '../../packages/legacy/src/shims/navigation/draftChatIntent';

/** Same key JourneyPage reads — clear so draft open does not revive the prior chat. */
const CANVAS_ACTIVE_CHAT_TAB_KEY = 'canvas-active-chat-tab';

function clearPersistedActiveChatTab(): void {
  try {
    sessionStorage.removeItem(CANVAS_ACTIVE_CHAT_TAB_KEY);
  } catch {
    // ignore
  }
}

/** Minimal chat fields needed to open playground / AMS from the sidebar. */
export type OpenableChat = {
  chat_id: string;
  title?: string | null;
  project_id?: string | null;
  journey_ids?: string[];
  type?: string | null;
};

export type NavigateLike = NavigateFunction;

function normalizedTitle(chat: Pick<OpenableChat, 'title'> | { title?: string | null }): string | undefined {
  const trimmed = typeof chat.title === 'string' ? chat.title.trim() : '';
  return trimmed.length > 0 ? trimmed : undefined;
}

function tabLabel(chat: Pick<OpenableChat, 'title'> | { title?: string | null }, fallback: string): string {
  return normalizedTitle(chat) ?? fallback;
}

/** API/list sometimes use "collab chat"; canvas checks for "collab-chat". */
function normalizeChatType(type?: string | null): string | undefined {
  if (!type) return undefined;
  const trimmed = type.trim();
  if (!trimmed) return undefined;
  if (trimmed === 'collab chat') return 'collab-chat';
  return trimmed;
}

/**
 * Open a regular / collab chat.
 *
 * Drive JourneyPage + shell tabs via navigate state. Do NOT always emit
 * `open-chat-tab` — dual open races on the first click from outside playground.
 *
 * Exception: when leaving a ServiceNow/AMS chat, Canvas keeps the AMS doc tab
 * selected and its tab-lead sync blocks a normal journey tab — dispatch
 * `open-chat-tab` in that case only.
 */
export function openRegularChat(
  navigate: NavigateLike,
  chat: OpenableChat,
  pathname?: string,
): void {
  const chatId = chat.chat_id;
  if (!chatId) return;

  clearDraftChatIntent();
  const title = normalizedTitle(chat);
  const label = tabLabel(chat, 'Untitled');

  noteUserOpenedPlaygroundChat(chatId);
  // Switch Canvas off the AMS doc tab before URL/session update races with
  // tab-lead sync that would yank selection back to the ServiceNow chat.
  syncCanvasDocTabWhenLeavingAms(pathname, chatId, title ?? label);

  navigate(`/playground/${chatId}`, {
    state: {
      tabLabel: label,
      sessionId: chatId,
      conversationTitle: title,
      journey_ids: chat.journey_ids ?? [],
      project_id: chat.project_id ?? undefined,
      projectId: chat.project_id ?? undefined,
      chatType: normalizeChatType(chat.type),
      // Clear any prior ServiceNow AMS intent so Canvas/JourneyPage cannot
      // reopen the previous AMS tab on top of this chat.
      openAmsRemediateChat: false,
      amsChatSessionId: undefined,
    },
  });
}

/**
 * Router state for a draft "New chat" shell tab.
 * No sessionId — JourneyPage's existing guards skip create when
 * `openDraftChatTab` / `chatInitiator: 'journey-page'` are set (no web edits).
 * AppShell draft is reinforced by DraftChatIntentSync via `new-draft-chat-tab`.
 */
export const DRAFT_CHAT_NAV_STATE = {
  tabLabel: 'New chat',
  openDraftChatTab: true,
  // Existing JourneyPage guard after AppShell strips openDraftChatTab.
  chatInitiator: 'journey-page' as const,
  openAmsRemediateChat: false,
  amsChatSessionId: undefined,
};

/**
 * Mark draft intent + clear persisted active chat so JourneyPage does not
 * revive the previous session. Call before NavLink navigation or via openDraftChat.
 */
export function prepareDraftChatNav(): void {
  markDraftChatIntent();
  clearPersistedActiveChatTab();
  // Same effect as AppShell handleStartNewChatTab — clear prior journey ids so
  // the draft tab does not briefly show the previous open chat's canvas.
  try {
    useCanvasSessionStore.getState().clearSession();
  } catch {
    // store may be unavailable in unit tests
  }
}

/**
 * Open a draft chat tab (tab-bar "+" / Recent "Start new chat").
 * Does NOT call createChat — session is created on first message (web parity).
 * Sidebar "New chat" NavLink should call prepareDraftChatNav() on click too.
 *
 * PlaygroundTabNavigateProvider forces PUSH when leaving `/playground/:chatId`
 * with draft intent active, so useTabManager opens a new shell tab instead of
 * overriding the open chat (REPLACE + downgrade guard).
 */
export function openDraftChat(navigate: NavigateLike): void {
  prepareDraftChatNav();
  navigate('/playground', { state: { ...DRAFT_CHAT_NAV_STATE } });
}

/**
 * Open a chat that already has a session id (e.g. Framework RecentChatsSection
 * still creates via createChat, then calls onChatCreated).
 */
export function openNewChat(
  navigate: NavigateLike,
  chatId: string,
  label: string = 'Untitled',
  pathname?: string,
): void {
  if (!chatId) return;
  clearDraftChatIntent();
  noteUserOpenedPlaygroundChat(chatId);
  syncCanvasDocTabWhenLeavingAms(pathname, chatId, label);

  navigate(`/playground/${chatId}`, {
    state: {
      tabLabel: label,
      sessionId: chatId,
      conversationTitle: label === 'Untitled' || label === 'New chat' ? undefined : label,
      chatInitiator: 'new-tab',
      openAmsRemediateChat: false,
      amsChatSessionId: undefined,
    },
  });
}

/**
 * Open a ServiceNow remediate chat via AMS dashboard flow.
 *
 * Navigate with AMS flags in location.state only (no query string — shell tabs
 * key on pathname, and Canvas already reads state). Do NOT also emit
 * `riai:ams:open`: Canvas has a location effect that opens AMS from state;
 * emitting + navigating double-opens and races on the first click.
 *
 * Does not take pathname / call syncCanvasDocTabWhenLeavingAms: opening SN must
 * keep/create the AMS doc tab, not switch to a normal journey chat tab.
 */
export function openServiceNowChat(navigate: NavigateLike, chat: OpenableChat): void {
  const chatId = chat.chat_id;
  if (!chatId) return;

  clearDraftChatIntent();
  const title = normalizedTitle(chat);
  const label = tabLabel(chat, 'Untitled');

  markAmsChatId(chatId);
  noteUserOpenedPlaygroundChat(chatId);

  navigate(`/playground/${chatId}`, {
    state: {
      tabLabel: label,
      conversationTitle: title,
      openAmsRemediateChat: true,
      amsChatSessionId: chatId,
      sessionId: chatId,
    },
  });
}
