import React from 'react';
import { TabBar } from '@riai/canvas-ui';
import { useTabManager, type UseTabManagerOptions } from '../../tabs/useTabManager';

export interface TabBarSectionProps extends UseTabManagerOptions {
  onNewTab?: () => void;
}

export const TabBarSection: React.FC<TabBarSectionProps> = ({
  onNewTab,
  storageKey,
  homePath,
}) => {
  const { tabs, activeTabId, activateTab, closeTab } = useTabManager({ storageKey, homePath });
  if (tabs.length === 0 && !onNewTab) return null;
  return (
    <TabBar
      tabs={tabs}
      activeTabId={activeTabId}
      onActivate={activateTab}
      onClose={closeTab}
      onNew={onNewTab}
    />
  );
};
