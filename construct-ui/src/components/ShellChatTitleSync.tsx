/**
 * Bridges legacy web title events → construct-ui chatSyncStore → shell tab labels.
 *
 * ChatPanel / Canvas emit `conversation-title-detected` and mark entity sync
 * `kind: 'renamed'`. With the shell sidebar, that never reached AppTabBar, so
 * tabs stayed on pathToLabel UUIDs after the real title arrived.
 *
 * Mount once under the shell router (see App.tsx). Renders nothing.
 */
import { useEffect } from 'react';
import { useEntitySyncStore } from '@/stores/useEntitySyncStore';
import { useConversationTitleByChatStore } from '@/stores/conversationTitleByChatStore';
import { useChatSyncStore } from '../shared/stores/chatSyncStore';

function applyTitle(chatId: string | undefined, title: string | undefined | null): void {
  const id = chatId?.trim();
  const next = title?.trim();
  if (!id || !next) return;
  if (useChatSyncStore.getState().titleByChatId[id] === next) return;
  useChatSyncStore.getState().setTitle(id, next);
}

export function ShellChatTitleSync(): null {
  // Stream / form title detection (ChatPanel + Canvas).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; chatSessionId?: string }>)
        .detail;
      applyTitle(detail?.chatSessionId, detail?.title);
    };
    window.addEventListener('conversation-title-detected', handler);
    return () => window.removeEventListener('conversation-title-detected', handler);
  }, []);

  // ChatPanel renameChatSession → markChatUpdated({ kind: 'renamed' }).
  // (Sidebar renames already hit chatSyncStore via RiaiSidebarAdapter.onChatRenamed.)
  useEffect(() => {
    return useEntitySyncStore.subscribe((state, prev) => {
      const update = state.lastChatUpdate;
      if (!update || update === prev.lastChatUpdate) return;
      if (update.kind !== 'renamed') return;
      applyTitle(update.chatId, update.title);
    });
  }, []);

  // After reload, sessionStorage may already have titles while shell tabs show UUIDs.
  useEffect(() => {
    const titles = useConversationTitleByChatStore.getState().titleByChatId;
    for (const [chatId, title] of Object.entries(titles)) {
      applyTitle(chatId, title);
    }
  }, []);

  return null;
}
