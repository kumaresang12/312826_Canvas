import type { NavigateFunction } from 'react-router-dom';
import { noteUserOpenedPlaygroundChat } from '../../packages/legacy/src/shims/navigation/rewritePlaygroundNavigate';
import {
  markAmsChatId,
  syncCanvasDocTabWhenLeavingAms,
} from '../../packages/legacy/src/shims/navigation/amsPlaygroundChat';

export { isMarkedAmsChatId, markAmsChatId } from '../../packages/legacy/src/shims/navigation/amsPlaygroundChat';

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
 * No sessionId — JourneyPage skips session create; AppShell opens `__draft__`.
 * Session is created only when the user sends the first message (web parity).
 */
export const DRAFT_CHAT_NAV_STATE = {
  tabLabel: 'New chat',
  openDraftChatTab: true,
  openAmsRemediateChat: false,
  amsChatSessionId: undefined,
} as const;

/**
 * Open a draft chat tab (tab-bar "+").
 * Does NOT call createChat — that happens on first message via AppShell draft flow.
 * Sidebar "New chat" uses SidebarNavItem + DRAFT_CHAT_NAV_STATE.
 */
export function openDraftChat(navigate: NavigateLike, _pathname?: string): void {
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
