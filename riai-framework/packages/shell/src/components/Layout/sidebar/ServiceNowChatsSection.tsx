import React from 'react';
import { SidebarSection } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '../../../sidebar';
import { ChatItem } from './ChatItem';

export const ServiceNowChatsSection: React.FC = () => {
  const { serviceNowChats, isLoading, errors } = useSidebarData();
  const { renameChat, deleteChat } = useSidebarActions();

  // Hide when there's no data AND no error — never hide if the fetch failed
  if (!isLoading.chats && serviceNowChats.length === 0 && !errors.chats) return null;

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
      {serviceNowChats.map((chat) => (
        <ChatItem
          key={chat.chat_id}
          chat={chat}
          onRename={(id, title) => renameChat(id, title)}
          onDelete={(id) => deleteChat(id)}
        />
      ))}
    </SidebarSection>
  );
};
