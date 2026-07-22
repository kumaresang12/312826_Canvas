import React, { useCallback, useMemo, useState } from "react";

import { Chat } from "@riai/canvas-ui";
import type { ChatMessage as RiaiChatMessage } from "@riai/canvas-ui";

import type { ChatMessage } from "../hooks/useSession";
import { useRightPanel } from "../stores";

import { AssistantMessageContent } from "./chat/AssistantMessageContent";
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
    onFailUploadStream?: () => void;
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
  const { contentType, contentProps } = useRightPanel();
  const [inputValue, setInputValue] = useState("");
  const [agentValue, setAgentValue] = useState<string | null>(
    chatProps?.initialAgent ?? null,
  );
  const [modelValue, setModelValue] = useState<string | null>(
    chatProps?.initialModel ?? null,
  );

  const handleSend = useCallback(() => {
    const trimmed = inputValue.trim();
    if (!trimmed || !chatProps?.onSendMessage) return;
    chatProps.onSendMessage(trimmed, modelValue ?? undefined);
    setInputValue("");
  }, [inputValue, modelValue, chatProps]);

  const chatMessages = useMemo(
    () =>
      (chatProps?.messages ?? [])
        .filter((m) => m.role === "user" || m.role === "assistant")
        .map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
    [chatProps?.messages],
  );

  const renderAssistantContent = useCallback(
    (msg: RiaiChatMessage) => {
      const original = chatProps?.messages.find((m) => m.id === msg.id);
      if (!original) return undefined;
      return <AssistantMessageContent message={original} />;
    },
    [chatProps?.messages],
  );

  const renderContent = () => {
    switch (contentType) {
      case "chat":
        if (!chatProps) {
          return (
            <div className="app-right-panel__empty">
              Chat panel requires props
            </div>
          );
        }
        return (
          <Chat
            key={chatProps.chatSessionId ?? "no-chat-session"}
            messages={chatMessages}
            inputValue={inputValue}
            onInputChange={setInputValue}
            onSend={handleSend}
            agentValue={agentValue}
            onAgentChange={(key) => setAgentValue(String(key))}
            modelValue={modelValue}
            onModelChange={(key) => setModelValue(String(key))}
            isLoading={chatProps.isLoading}
            isStreaming={chatProps.isStreaming}
            isDisabled={chatProps.isReadOnly}
            renderAssistantContent={renderAssistantContent}
            previewEmptyState={chatProps.previewEmptyState}
            title="Chat"
            onExpandClick={chatProps.onCloseChat}
            className="h-full"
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
          />
        );

      case null:
        return <div className="app-right-panel__empty">No panel selected</div>;

      default:
        return <div className="app-right-panel__empty">Unknown panel type</div>;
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
