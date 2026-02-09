import React from 'react';

import type { ChatTab } from '../hooks/useChatTabs';
import type { ChatMessage } from '../hooks/useSession';

import ChatPanel from './ChatPanel';

interface RightPanelProps {
  /**
   * Chat-specific props
   */
  chatProps?: {
    tabs: ChatTab[];
    activeTab: ChatTab | null;
    messages: ChatMessage[];
    isLoading?: boolean;
    onCloseTab?: (tabId: string) => void;
    onNewTab?: () => void;
    onSetActiveTab?: (tabId: string) => void;
  };
}

/**
 * Right Panel Container Component
 *
 * Always renders the Chat panel. Step Configuration is now handled
 * by the StepConfigurationAccordion component at the bottom of the screen.
 */
const RightPanel: React.FC<RightPanelProps> = ({ chatProps }) => {
  if (!chatProps) {
    return (
      <aside className="app-right-panel col-[3] row-[2] w-[423px] min-w-[423px] max-w-[423px] flex flex-col border-l border-[var(--color-border-light)] bg-[var(--color-bg-default)] overflow-hidden rounded-lg m-[var(--spacing-sm)] mr-[var(--spacing-sm)] mb-[var(--spacing-sm)] ml-[var(--spacing-xs)] shadow-sm h-[calc(100vh-73px-16px)] shrink-0">
        <div className="w-full h-full flex flex-col overflow-hidden min-h-0">
          <div className="flex items-center justify-center h-full text-[var(--color-text-secondary)] text-sm p-5">
            Chat panel requires props
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside className="app-right-panel col-[3] row-[2] w-[423px] min-w-[423px] max-w-[423px] flex flex-col border-l border-[var(--color-border-light)] bg-[var(--color-bg-default)] overflow-hidden rounded-lg m-[var(--spacing-sm)] mr-[var(--spacing-sm)] mb-[var(--spacing-sm)] ml-[var(--spacing-xs)] shadow-sm h-[calc(100vh-73px-16px)] shrink-0">
      <div className="w-full h-full flex flex-col overflow-hidden min-h-0">
        <ChatPanel
          tabs={chatProps.tabs}
          activeTab={chatProps.activeTab}
          messages={chatProps.messages}
          isLoading={chatProps.isLoading}
          onCloseTab={chatProps.onCloseTab}
          onNewTab={chatProps.onNewTab}
          onSetActiveTab={chatProps.onSetActiveTab}
        />
      </div>
    </aside>
  );
};

export default RightPanel;
