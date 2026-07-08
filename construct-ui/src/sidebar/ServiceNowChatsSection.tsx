import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { SidebarSection } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '@riai/canvas-shell';
import { ChatItem } from '@riai/canvas-shell';
import { selectServiceNowChats } from './selectors';

export const ServiceNowChatsSection: React.FC = () => {
  const navigate = useNavigate();
  const { allChats, isLoading, errors, favoritedChatIds } = useSidebarData();
  const { renameChat, deleteChat, toggleFavorite } = useSidebarActions();
  const chats = useMemo(() => selectServiceNowChats(allChats), [allChats]);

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
          onClick={(id) =>
            navigate(`/playground/${id}`, {
              state: { tabLabel: chat.title || 'Untitled' },
            })
          }
          onAddToFavorites={(id, add) => toggleFavorite('chat_session', id, add)}
          onRename={(id, title) => renameChat(id, title)}
          onDelete={(id) => deleteChat(id)}
        />
      ))}
    </SidebarSection>
  );
};
