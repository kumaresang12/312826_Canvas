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
import { useStrategyFlowStore } from '@/stores/strategyFlowStore';
import { useEntitySyncStore } from '@/stores/useEntitySyncStore';
import { useChatSyncStore } from '../shared/stores/chatSyncStore';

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

/**
 * Detach the shared on-screen journey when opening another chat so tab 1's
 * canvas does not stay visible on tab 2. Per-tab caches are left alone so
 * AppShell can restore a chat that already has its own journey.
 */
function clearSharedJourneySurface(): void {
  try {
    useStrategyFlowStore.getState().setDocument(null);
  } catch {
    // ignore
  }
  try {
    useCanvasSessionStore.getState().setJourneyId(null);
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

/** Shell pathToLabel turns a UUID path segment into "6348f073 F26f 4d94 …". */
function looksLikePathDerivedUuidLabel(label: string): boolean {
  return /^[0-9a-f]{8}\s+[0-9a-f]{4}\b/i.test(label.trim());
}

function normalizedTitle(chat: Pick<OpenableChat, 'title'> | { title?: string | null }): string | undefined {
  const trimmed = typeof chat.title === 'string' ? chat.title.trim() : '';
  if (!trimmed || trimmed === 'Untitled' || trimmed === 'New chat') return undefined;
  if (looksLikePathDerivedUuidLabel(trimmed)) return undefined;
  return trimmed;
}

function resolveOpenTitle(chat: OpenableChat): string | undefined {
  const fromChat = normalizedTitle(chat);
  if (fromChat) return fromChat;
  try {
    const fromSync = useChatSyncStore.getState().titleByChatId[chat.chat_id]?.trim();
    if (fromSync) return fromSync;
  } catch {
    // ignore
  }
  return undefined;
}

function tabLabel(chat: OpenableChat, fallback: string): string {
  return resolveOpenTitle(chat) ?? fallback;
}

/** Keep shell tabs in sync when opening with a known title (existing tabs ignore state.tabLabel). */
function rememberTitleForTab(chatId: string, title: string | undefined): void {
  if (!title) return;
  if (useChatSyncStore.getState().titleByChatId[chatId] === title) return;
  useChatSyncStore.getState().setTitle(chatId, title);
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
  clearSharedJourneySurface();
  const title = resolveOpenTitle(chat);
  const label = tabLabel(chat, 'Untitled');
  rememberTitleForTab(chatId, title);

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
 * Open a draft chat tab (tab-bar "+" / Recent "Start new chat" / project ⋯
 * "Create New Chat"). Does NOT call createChat — session is created on first
 * message (web parity). Sidebar "New chat" NavLink should call
 * prepareDraftChatNav() on click too.
 *
 * PlaygroundTabNavigateProvider forces PUSH when leaving `/playground/:chatId`
 * with draft intent active, so useTabManager opens a new shell tab instead of
 * overriding the open chat (REPLACE + downgrade guard).
 *
 * When already on playground, also emit `new-draft-chat-tab` with projectId
 * (same as web `openNewDraftTabInPlayground`).
 */
export function openDraftChat(
  navigate: NavigateLike,
  opts?: { projectId?: string; isOnPlayground?: boolean },
): void {
  prepareDraftChatNav();
  const projectId = opts?.projectId?.trim();
  const projectState = projectId ? { projectId, project_id: projectId } : {};

  if (opts?.isOnPlayground) {
    window.dispatchEvent(
      new CustomEvent('new-draft-chat-tab', {
        detail: projectId ? { projectId, project_id: projectId } : {},
      }),
    );
    navigate('/playground', {
      replace: true,
      state: {
        ...DRAFT_CHAT_NAV_STATE,
        ...projectState,
      },
    });
    return;
  }

  navigate('/playground', {
    state: {
      ...DRAFT_CHAT_NAV_STATE,
      ...projectState,
    },
  });
}

/**
 * Sidebar "Create Project" — web parity: create a session, then open playground
 * with the project configuration panel (`openProjectConfiguration`).
 */
export async function openSidebarCreateProject(
  navigate: NavigateLike,
  createChat: () => Promise<{ chatId: string }>,
): Promise<void> {
  clearDraftChatIntent();
  const { chatId } = await createChat();
  if (!chatId) {
    throw new Error('Chat session id missing in create response');
  }

  noteUserOpenedPlaygroundChat(chatId);
  navigate('/playground', {
    replace: true,
    state: {
      tabLabel: 'Untitled',
      sessionId: chatId,
      chatInitiator: 'journey-page',
      openProjectConfiguration: true,
      projectConfigMode: 'save',
      // Web parity with web/src/components/Sidebar.tsx create-project flow:
      // seeds the first user turn so JourneyPage opens the project config panel
      // with an initial message (not a blank draft).
      initialMessage: 'Hello',
      projectCreationTriggeredBy: 'sidebar_create_project',
      openAmsRemediateChat: false,
      amsChatSessionId: undefined,
    },
  });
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
  const title = resolveOpenTitle(chat);
  const label = tabLabel(chat, 'Untitled');
  rememberTitleForTab(chatId, title);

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

/**
 * Open an archived project in read-only detail view (web parity:
 * `/home/archive/:projectId` + `isReadOnly: true`).
 */
export function openArchivedProject(navigate: NavigateLike, projectId: string): void {
  if (!projectId) return;
  navigate(`/home/archive/${projectId}`, {
    state: {
      isReadOnly: true,
      projectId,
      project_id: projectId,
    },
  });
}

/**
 * After Restore: if playground is showing that project as read-only, clear the flag.
 */
export function clearPlaygroundReadOnlyAfterRestore(
  navigate: NavigateLike,
  pathname: string,
  locationState: unknown,
  restoredProjectId: string,
): void {
  if (!restoredProjectId) return;
  const onPlayground =
    pathname === '/playground' || pathname.startsWith('/playground/');
  if (!onPlayground) return;

  const state =
    locationState && typeof locationState === 'object'
      ? (locationState as {
          projectId?: string;
          project_id?: string;
          isReadOnly?: boolean;
        })
      : null;
  const currentProjectId = state?.projectId ?? state?.project_id;
  if (!state?.isReadOnly || currentProjectId !== restoredProjectId) return;

  navigate(pathname, {
    replace: true,
    state: {
      ...state,
      isReadOnly: false,
    },
  });
}

/**
 * After sidebar Restore: web marks entity sync (`kind: 'updated'`) so
 * ProjectDetailPage leaves `/home/archive/:id` → `/home/projects`, and clears
 * playground isReadOnly when that project is open.
 */
export function afterSidebarProjectRestored(
  navigate: NavigateLike,
  pathname: string,
  locationState: unknown,
  restoredProjectId: string,
  projectName?: string,
): void {
  if (!restoredProjectId) return;

  try {
    useEntitySyncStore.getState().markProjectUpdated({
      projectId: restoredProjectId,
      project_name: projectName?.trim() || 'Untitled',
      kind: 'updated',
    });
  } catch {
    // store may be unavailable in unit tests
  }

  clearPlaygroundReadOnlyAfterRestore(
    navigate,
    pathname,
    locationState,
    restoredProjectId,
  );

  // If still on the archived detail route, leave it (API 404s once restored).
  if (
    pathname === `/home/archive/${restoredProjectId}` ||
    pathname.startsWith(`/home/archive/${restoredProjectId}/`)
  ) {
    navigate('/home/projects', {
      state: {
        restoreToast: {
          title: `${projectName?.trim() || 'Untitled'} project restored successfully.`,
          variant: 'success',
        },
      },
    });
  }
}
