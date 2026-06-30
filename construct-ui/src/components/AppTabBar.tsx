import React from 'react';
import { useNavigate } from 'react-router-dom';
import { TabBarSection } from '@riai/canvas-shell';

export const AppTabBar: React.FC = () => {
  const navigate = useNavigate();
  return (
    <TabBarSection
      storageKey="riai-tabs"
      homePath="/home"
      onNewTab={() => navigate('/playground', { state: { tabLabel: 'New chat' } })}
    />
  );
};
