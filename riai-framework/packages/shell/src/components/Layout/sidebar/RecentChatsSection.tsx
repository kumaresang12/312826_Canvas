import React, { useMemo } from 'react';
import type { ChatEntry } from '@riai/canvas-contracts';
import { SidebarSection, SidebarListItem, ChatIcon, ConfirmModal, FeaturedIcon, useToast, AlertTriangleIcon } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '../../../sidebar';
import { useSidebarContext } from '../../../sidebar/SidebarDataContext';
import { useDeleteConfirmation } from '../../../hooks';
import { ChatItem } from './ChatItem';

interface Props {
  /**
   * Optional filter applied to `allChats` before rendering.
   * Use this to supply product-specific chat partitioning (e.g. exclude ServiceNow chats).
   * Default: shows all chats.
   */
  filter?: (chats: ChatEntry[]) => ChatEntry[];
  /** Called when a chat item is clicked. Typically used to navigate to /playground/:chatId. */
  onChatClick?: (chatId: string, title: string | null) => void;
  /** Called after "Start new chat" creates a chat successfully. chatId is the new chat's ID. */
  onChatCreated?: (chatId: string) => void;
}

export const RecentChatsSection: React.FC<Props> = ({ filter, onChatClick, onChatCreated }) => {
  const { allChats, isLoading, errors, favoritedChatIds } = useSidebarData();
  const recentChats = useMemo(
    () => (filter ? filter(allChats) : allChats),
    [allChats, filter],
  );
  const { createChat, renameChat, deleteChat, toggleFavorite } = useSidebarActions();
  const { config } = useSidebarContext();
  const hasAdapter = !!config?.adapter;
  const toast = useToast();

  const deleteConfirmation = useDeleteConfirmation<{ id: string; title?: string }>(
    async (target) => {
      await deleteChat(target.id);
    },
    {
      onSuccess: (target) => {
        toast.success(`"${target.title || 'Chat'}" deleted`);
      },
      onError: (_target, error) => {
        toast.error(error instanceof Error ? error.message : "Couldn't delete chat");
      },
    }
  );

  async function handleCreateChat() {
    const result = await createChat();
    onChatCreated?.(result.chatId);
  }

  return (
    <SidebarSection title="Recent Chats" defaultOpen>
      {/* "Start new chat" always shown when adapter is configured */}
      {hasAdapter && (
        <SidebarListItem
          icon={<ChatIcon size={14} />}
          label="Start new chat"
          onClick={() => void handleCreateChat()}
        />
      )}
      {isLoading.chats && (
        <>
          {[70, 55, 80].map((w, i) => (
            <div key={i} className="canvas-sidebar-skeleton-row">
              <div className="canvas-sidebar-skeleton-icon" />
              <div className="canvas-sidebar-skeleton-text" style={{ width: `${w}%` }} />
            </div>
          ))}
        </>
      )}
      {!isLoading.chats && errors.chats && (
        <p className="canvas-sidebar__empty">Failed to fetch</p>
      )}
      {!isLoading.chats && !errors.chats && recentChats.length === 0 && (
        <p className="canvas-sidebar__empty">
          {hasAdapter ? 'No recent chats' : 'No adapter configured'}
        </p>
      )}
      {recentChats.map((chat) => (
        <ChatItem
          key={chat.chat_id}
          chat={chat}
          isFavorited={favoritedChatIds.has(chat.chat_id)}
          onClick={onChatClick ? (id) => onChatClick(id, chat.title) : undefined}
          onAddToFavorites={(id, add) => toggleFavorite('chat_session', id, add)}
          onRename={(id, title) => renameChat(id, title)}
          onDelete={async (id) => {
            const chatEntry = recentChats.find((c) => c.chat_id === id);
            deleteConfirmation.requestConfirmation({ id, title: chatEntry?.title ?? undefined });
          }}
        />
      ))}

      {/* Delete confirmation modal */}
      <ConfirmModal
        isOpen={deleteConfirmation.isOpen}
        onOpenChange={(open) => !open && deleteConfirmation.cancel()}
        title="Are you sure?"
        description="This action cannot be undone. This will permanently delete the chat and all associated data."
        icon={<FeaturedIcon icon={AlertTriangleIcon} color="warning" size="lg" />}
        cancelLabel="No, Cancel"
        confirmLabel="Yes, Proceed"
        confirmVariant="destructive"
        isLoading={deleteConfirmation.isDeleting}
        onConfirm={() => void deleteConfirmation.confirm()}
      />
    </SidebarSection>
  );
};
