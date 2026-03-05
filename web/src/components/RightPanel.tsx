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
    activeStreams?: number;
    onSendMessage?: (content: string) => Promise<void>;
    onCloseChat?: () => void;
    onMetadataSubmit?: (messageId: string) => void;
    projectId?: string;
    chatSessionId?: string;
    onAddFileUploadMessages?: (
      files: File[],
      content?: string,
      isInitialCombined?: boolean
    ) => void;
    startTextStreamOnly?: (content: string, onStreamComplete?: () => void) => void;
    onStartUploadStream?: () => void;
    processSSEMessage?: (event: import('../hooks/useSSE').SSEMessage) => void;
    clearUploadStreaming?: () => void;
    onFailUploadStream?: () => void;
    onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
    onAddUserMessageOnly?: (content: string) => void;
    onAddAssistantMessageOnly?: (content: string) => void;
    showEmptyStateMessage?: boolean;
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
            activeStreams={chatProps.activeStreams}
            onSendMessage={chatProps.onSendMessage}
            onCloseChat={chatProps.onCloseChat}
            onMetadataSubmit={chatProps.onMetadataSubmit}
            projectId={chatProps.projectId}
            chatSessionId={chatProps.chatSessionId}
            onAddFileUploadMessages={chatProps.onAddFileUploadMessages}
            startTextStreamOnly={chatProps.startTextStreamOnly}
            onStartUploadStream={chatProps.onStartUploadStream}
            processSSEMessage={chatProps.processSSEMessage}
            clearUploadStreaming={chatProps.clearUploadStreaming}
            onFailUploadStream={chatProps.onFailUploadStream}
            onAppendPPTArtifact={chatProps.onAppendPPTArtifact}
            onAddUserMessageOnly={chatProps.onAddUserMessageOnly}
            onAddAssistantMessageOnly={chatProps.onAddAssistantMessageOnly}
            showEmptyStateMessage={chatProps.showEmptyStateMessage}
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
    <aside className="app-right-panel col-[3] row-[2] w-[var(--size-right-panel-width)] min-w-[var(--size-right-panel-width)] max-w-[var(--size-right-panel-width)] flex flex-col border-l border-[var(--color-border-light)] bg-[var(--color-bg-default)] overflow-hidden rounded-lg m-[var(--spacing-sm)] mr-[var(--spacing-sm)] mb-[var(--spacing-sm)] ml-[var(--spacing-xs)] shadow-sm h-[98%] shrink-0 min-h-0">
      <div className="w-full h-full flex flex-col overflow-hidden min-h-0">{renderContent()}</div>
    </aside>
  );
};

export default RightPanel;
