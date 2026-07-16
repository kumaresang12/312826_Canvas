import React, { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { SidebarSection, ConfirmModal, FeaturedIcon, useToast, AlertTriangleIcon } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions, useDeleteConfirmation } from '@riai/canvas-shell';
import { ChatItem } from '@riai/canvas-shell';
import { selectServiceNowChats } from './selectors';
import { openServiceNowChat } from './openChatNavigation';

export const ServiceNowChatsSection: React.FC = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats, isLoading, errors, favoritedChatIds } = useSidebarData();
  const { renameChat, deleteChat, toggleFavorite } = useSidebarActions();
  const chats = useMemo(() => selectServiceNowChats(allChats), [allChats]);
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

  return (
    <SidebarSection title="ServiceNow Chats" defaultOpen>
      {isLoading.chats && (
        <div className="canvas-sidebar-skeleton-row">
          <div className="canvas-sidebar-skeleton-icon" />
          <div className="canvas-sidebar-skeleton-text" style={{ width: '65%' }} />
        </div>
      )}
      {!isLoading.chats && errors.chats && (
        <p className="canvas-sidebar__empty">Failed to fetch</p>
      )}
      {!isLoading.chats && !errors.chats && chats.length === 0 && (
        <p className="canvas-sidebar__empty">No ServiceNow chats</p>
      )}
      {chats.map((chat) => (
        <ChatItem
          key={chat.chat_id}
          chat={chat}
          isFavorited={favoritedChatIds.has(chat.chat_id)}
          onClick={() => openServiceNowChat(navigate, chat, pathname)}
          onAddToFavorites={(id, add) => toggleFavorite('chat_session', id, add)}
          onRename={(id, title) => renameChat(id, title)}
          onDelete={async (id) => {
            const chatEntry = chats.find((c) => c.chat_id === id);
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
