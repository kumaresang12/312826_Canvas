import React from 'react';

import { useRightPanel } from '../contexts/RightPanelContext';
import type { ChatMessage } from '../hooks/useSession';

import ChatPanel from './ChatPanel';
import StepConfigPanel from './StepConfigPanel';

interface RightPanelProps {
  /**
   * Chat-specific props (only used when contentType is 'chat')
   */
  chatProps?: {
    messages: ChatMessage[];
    isLoading?: boolean;
    isStreaming?: boolean;
    onSendMessage?: (content: string) => Promise<void>;
    onCloseChat?: () => void;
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
            messages={chatProps.messages}
            isLoading={chatProps.isLoading}
            isStreaming={chatProps.isStreaming}
            onSendMessage={chatProps.onSendMessage}
            onCloseChat={chatProps.onCloseChat}
          />
        );

      case 'step':
        return (
          <StepConfigPanel
            stepId={contentProps?.stepId}
            phaseId={contentProps?.phaseId}
            step={contentProps?.step}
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
