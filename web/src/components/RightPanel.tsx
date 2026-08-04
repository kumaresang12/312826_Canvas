import React from "react";
import { useTranslation } from "react-i18next";

import type { ChatMessage } from "../hooks/useSession";
import { useRightPanel } from "../stores";

import ChatPanel from "./ChatPanel";
import StepConfigPanel from "./StepConfigPanel";

interface RightPanelProps {
  /**
   * Chat-specific props (only used when contentType is 'chat')
   */
  chatProps?: {
    messages: ChatMessage[];
    isLoading?: boolean;
    isStreaming?: boolean;
    activeStreams?: number;
    onSendMessage?: (
      content: string,
      model?: string,
      options?: { askMode?: boolean | null },
    ) => Promise<void>;
    onCloseChat?: () => void;
    onMetadataSubmit?: (messageId: string) => void;
    projectId?: string;
    chatSessionId?: string;
    onAddFileUploadMessages?: (
      files: File[],
      content?: string,
      isInitialCombined?: boolean,
    ) => void;
    startTextStreamOnly?: (
      content: string,
      onStreamComplete?: () => void,
      options?: { askMode?: boolean | null },
    ) => void;
    onStartUploadStream?: () => void;
    processSSEMessage?: (event: import("../hooks/useSSE").SSEMessage) => void;
    clearUploadStreaming?: () => void;
    discardUploadStreamingBubble?: () => void;
    onFailUploadStream?: (errorMessage?: string) => void;
    onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
    onAddUserMessageOnly?: (content: string) => void;
    onAddAssistantMessageOnly?: (content: string) => void;
    isAgentCreationTab?: boolean;
    previewEmptyState?: React.ReactNode;
    initialAgent?: string;
    initialModel?: string;
    isReadOnly?: boolean;
    initialBoundaryMessageId?: string | null;
    isTemplateNoEdit: boolean;
    isTemplateReadOnly: boolean;
    isTemplateChat?: boolean;
    /** The approved/published version for a template — highlighted in the version list. */
    approvedVersionId?: string | null;
    templateStatus?: string | null;
    /** Server-side active_version_id from the journey entity, used to seed version context on page load (Phase 11). */
    journeyActiveVersionId?: string | null;
    /** Server-side active_version_label from the journey entity (chat header on resume). */
    journeyActiveVersionLabel?: string | null;
  };
}

/**
 * Right Panel Container Component
 *
 * Acts as a dynamic slot/container that renders different content
 * based on the contentType from RightPanelContext.
 *
 * Panel switching is NOT "hide only": we conditionally render by `contentType` in Zustand.
 * Chat history and session workers stay mounted in AppShell; choosing `chat` again shows the same data.
 */
const RightPanel: React.FC<RightPanelProps> = ({ chatProps }) => {
  const { t } = useTranslation("canvas");
  const { contentType, contentProps } = useRightPanel();

  const renderContent = () => {
    switch (contentType) {
      case "chat":
        if (!chatProps) {
          return (
            <div className="app-right-panel__empty">
              {t("rightPanel?.chatRequiresProps")}
            </div>
          );
        }
        return (
          <ChatPanel
            key={chatProps.chatSessionId ?? "no-chat-session"}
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
            onDiscardUploadStream={chatProps.discardUploadStreamingBubble}
            onFailUploadStream={chatProps.onFailUploadStream}
            onAppendPPTArtifact={chatProps.onAppendPPTArtifact}
            onAddUserMessageOnly={chatProps.onAddUserMessageOnly}
            onAddAssistantMessageOnly={chatProps.onAddAssistantMessageOnly}
            isAgentCreationTab={chatProps.isAgentCreationTab}
            previewEmptyState={chatProps.previewEmptyState}
            initialAgent={chatProps.initialAgent}
            initialModel={chatProps.initialModel}
            isReadOnly={chatProps.isReadOnly}
            initialBoundaryMessageId={chatProps.initialBoundaryMessageId}
            isTemplateNoEdit={chatProps.isTemplateNoEdit}
            isTemplateChat={chatProps.isTemplateChat}
            approvedVersionId={chatProps.approvedVersionId}
            templateStatus={chatProps.templateStatus}
            journeyActiveVersionId={chatProps.journeyActiveVersionId}
            journeyActiveVersionLabel={chatProps.journeyActiveVersionLabel}
          />
        );

      case "step":
        return (
          <StepConfigPanel
            stepId={contentProps?.stepId}
            phaseId={contentProps?.phaseId}
            journeyId={contentProps?.journeyId}
            step={contentProps?.step}
            onClose={contentProps?.onClose}
            isTemplateReadOnly
          />
        );

      case null:
        return <div className="app-right-panel__empty">{t("rightPanel?.noPanelSelected")}</div>;

      default:
        return <div className="app-right-panel__empty">{t("rightPanel?.unknownPanelType")}</div>;
    }
  };

  return (
    <aside className="app-right-panel flex h-full min-h-0 w-full min-w-0 max-w-none flex-shrink-0 flex-col overflow-hidden border-l border-[var(--color-border-light)] bg-[var(--color-bg-default)]">
      <div className="flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden">
        {renderContent()}
      </div>
    </aside>
  );
};

export default RightPanel;
