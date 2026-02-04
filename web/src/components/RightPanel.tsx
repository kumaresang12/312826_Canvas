import React from 'react';

import { useRightPanel } from '../contexts/RightPanelContext';
import type { ChatTab } from '../hooks/useChatTabs';
import type { ChatMessage } from '../hooks/useSession';

import ChatPanel from './ChatPanel';
import StepConfigPanel from './StepConfigPanel';

interface RightPanelProps {
  /**
   * Chat-specific props (only used when contentType is 'chat')
   */
  chatProps?: {
    tabs: ChatTab[];
    activeTab: ChatTab | null;
    messages: ChatMessage[];
    isLoading?: boolean;
    isStreaming?: boolean;
    onCloseTab?: (tabId: string) => void;
    onNewTab?: () => void;
    onSetActiveTab?: (tabId: string) => void;
    onSendMessage?: (content: string) => Promise<void>;
  };
}

/**
 * Right Panel Container Component
 *
 * Acts as a dynamic slot/container that renders different content
 * based on the contentType from RightPanelContext.
 *
 * The layout (width, padding, scroll behavior) remains fixed regardless
 * of which content is rendered inside.
 *
 * This ensures no layout shift when switching between different panel types.
 */
const RightPanel: React.FC<RightPanelProps> = ({ chatProps }) => {
  const { contentType, contentProps } = useRightPanel();

  // Render content based on contentType
  // All content is rendered inside the same container with fixed dimensions
  const renderContent = () => {
    switch (contentType) {
      case 'chat':
        if (!chatProps) {
          return <div className="app-right-panel__empty">Chat panel requires props</div>;
        }
        return (
          <ChatPanel
            tabs={chatProps.tabs}
            activeTab={chatProps.activeTab}
            messages={chatProps.messages}
            isLoading={chatProps.isLoading}
            isStreaming={chatProps.isStreaming}
            onCloseTab={chatProps.onCloseTab}
            onNewTab={chatProps.onNewTab}
            onSetActiveTab={chatProps.onSetActiveTab}
            onSendMessage={chatProps.onSendMessage}
          />
        );

      case 'step':
        return (
          <StepConfigPanel
            stepId={contentProps?.stepId}
            phaseId={contentProps?.phaseId}
            onClose={contentProps?.onClose}
          />
        );

      case null:
        return <div className="app-right-panel__empty">No panel selected</div>;

      default:
        return <div className="app-right-panel__empty">Unknown panel type</div>;
    }
  };

  return (
    <aside className="app-right-panel">
      <div className="app-right-panel__content">{renderContent()}</div>
    </aside>
  );
};

export default RightPanel;
