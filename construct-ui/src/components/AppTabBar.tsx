import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { TabBarSection, useSidebarActions } from '@riai/canvas-shell';

export const AppTabBar: React.FC = () => {
  const navigate = useNavigate();
  const { createChat } = useSidebarActions();

  const handleNewTab = useCallback(async () => {
    // Create a new chat via the API (same as sidebar "Start new chat")
    const result = await createChat();
    if (result) {
      navigate(`/playground/${result.chatId}`, { state: { tabLabel: 'New chat' } });
    }
  }, [createChat, navigate]);

  return (
    <TabBarSection
      storageKey="riai-tabs"
      homePath="/home"
      onNewTab={() => void handleNewTab()}
    />
  );
};
