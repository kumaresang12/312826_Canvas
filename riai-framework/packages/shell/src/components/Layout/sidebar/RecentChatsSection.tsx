import React from 'react';
import { SidebarSection, SidebarListItem, ChatIcon } from '@riai/canvas-ui';
import { useSidebarData, useSidebarActions } from '../../../sidebar';
import { useSidebarContext } from '../../../sidebar/SidebarDataContext';
import { ChatItem } from './ChatItem';

export const RecentChatsSection: React.FC = () => {
  const { recentChats, isLoading, errors } = useSidebarData();
  const { createChat, renameChat, deleteChat } = useSidebarActions();
  const { config } = useSidebarContext();
  const hasAdapter = !!config?.adapter;

  return (
    <SidebarSection title="Recent Chats" defaultOpen>
      {/* "Start new chat" always shown when adapter is configured */}
      {hasAdapter && (
        <SidebarListItem
          icon={<ChatIcon size={14} />}
          label="Start new chat"
          onClick={() => void createChat()}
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
          onRename={(id, title) => renameChat(id, title)}
          onDelete={(id) => deleteChat(id)}
        />
      ))}
    </SidebarSection>
  );
};
