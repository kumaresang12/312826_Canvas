import { useFavoritesStore } from '../stores/useFavoritesStore';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';
import { useTabContentStore } from '../stores/useTabContentStore';
import { useConversationTitleByChatStore } from '../stores/conversationTitleByChatStore';

export type DeletionEntityType = 'project' | 'chat_session';

interface SyncDeletionSuccessOptions {
  entityType: DeletionEntityType;
  entityId: string;
  onProjectRemoved?: (projectId: string) => void;
}

/**
 * Applies client-side delete side effects in one place so
 * project and chat delete can share the same workflow.
 */
export function syncDeletionSuccess(options: SyncDeletionSuccessOptions): void {
  const { entityType, entityId, onProjectRemoved } = options;
  const favoritesStore = useFavoritesStore.getState();
  const tabContentStore = useTabContentStore.getState();

  if (entityType === 'project') {
    favoritesStore.toggle('project', entityId, false);
    onProjectRemoved?.(entityId);

    const contentByChatId = tabContentStore.contentByChatId;
    for (const [chatId, content] of Object.entries(contentByChatId)) {
      if (content.projectId === entityId) {
        tabContentStore.removeTabContent(chatId);
      }
    }

    useEntitySyncStore.getState().markProjectUpdated({
      projectId: entityId,
      project_name: '',
      kind: 'archived',
    });
    tabContentStore.triggerSessionListRefresh();
    return;
  }

  favoritesStore.toggle('chat_session', entityId, false);
  useConversationTitleByChatStore.getState().clearTitleForChat(entityId);
  tabContentStore.removeTabContent(entityId);
  tabContentStore.triggerSessionListRefresh();
  useEntitySyncStore.getState().markChatUpdated({
    chatId: entityId,
    title: '',
    kind: 'deleted',
  });
}
