import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { SidebarSection } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '@riai/canvas-shell/sidebar';
import { ChatItem } from '@riai/canvas-shell';
import { selectServiceNowChats } from './selectors';

export const ServiceNowChatsSection: React.FC = () => {
  const navigate = useNavigate();
  const { allChats, isLoading, errors } = useSidebarData();
  const { renameChat, deleteChat } = useSidebarActions();
  const chats = useMemo(() => selectServiceNowChats(allChats), [allChats]);

  // Hide when there's no data AND no error — never hide if the fetch failed
  if (!isLoading.chats && chats.length === 0 && !errors.chats) return null;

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
      {chats.map((chat) => (
        <ChatItem
          key={chat.chat_id}
          chat={chat}
          onClick={(id) =>
            navigate(`/playground/${id}`, {
              state: { tabLabel: chat.title || 'Untitled' },
            })
          }
          onRename={(id, title) => renameChat(id, title)}
          onDelete={(id) => deleteChat(id)}
        />
      ))}
    </SidebarSection>
  );
};
