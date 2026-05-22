import React, { useCallback, useEffect, useState } from "react";

import ChatPanel from "../components/ChatPanel";
import { usePostCustomChatMessage } from "../api/session-api";
import { AmsIncidentDashboard } from "../components/dashboard/AmsIncidentDashboard";
import { CustomMessageProvider } from "../contexts/CustomMessageContext";
import { useAmsHydrationRequest } from "../hooks/useAmsHydrationRequest";
import { useSession } from "../hooks/useSession";

const AmsDashboardPage: React.FC = () => {
  const [activeAmsChatId, setActiveAmsChatId] = useState<string | undefined>(
    undefined,
  );
  const [isSideChatOpen, setIsSideChatOpen] = useState(false);
  const [activeDashboardTab, setActiveDashboardTab] = useState<
    "dashboard" | "ask-ai"
  >("dashboard");
  const { chatSessionId, isNewRequest } = useAmsHydrationRequest();
  const postCustomChatMessage = usePostCustomChatMessage();

  useEffect(() => {
    if (!isNewRequest || !chatSessionId) return;
    setActiveAmsChatId(chatSessionId);
    setIsSideChatOpen(true);
  }, [isNewRequest, chatSessionId]);

  const session = useSession({
    activeChatId: activeAmsChatId,
    isPrimary: true,
  });

  const messages = session.session?.messages ?? [];
  const shouldShowSideChat = isSideChatOpen && activeDashboardTab === "ask-ai";

  const postCustomMessage = useCallback(
    async (message: string, options?: { addToChat?: boolean }) => {
      const trimmed = message?.trim();
      const chatId = session.session?.sessionId;
      if (!trimmed || !chatId) return;

      await postCustomChatMessage(chatId, trimmed);
      if (options?.addToChat !== false) {
        session.addUserMessageOnly(trimmed);
      }
    },
    [postCustomChatMessage, session],
  );

  return (
    <CustomMessageProvider postCustomMessage={postCustomMessage}>
      <div className="relative h-full min-h-0 min-w-0 w-full overflow-hidden">
        <div className="flex h-full min-h-0 min-w-0 w-full">
          <div className="min-w-0 flex-1">
            <AmsIncidentDashboard
              onSelectChatSession={(chatSessionId) => {
                const normalized = chatSessionId.trim();
                if (!normalized) return;
                setActiveAmsChatId(normalized);
                setIsSideChatOpen(true);
              }}
              onActiveTabChange={(nextTab) => {
                setActiveDashboardTab(nextTab);
                if (nextTab === "ask-ai") {
                  setIsSideChatOpen(true);
                }
              }}
            />
          </div>
          {shouldShowSideChat ? (
            <aside className="h-full w-[420px] min-w-[360px] max-w-[520px] shrink-0 border-l border-border-light bg-bg-canvas">
              {activeAmsChatId ? (
                <ChatPanel
                  messages={messages}
                  isLoading={session.isLoading}
                  isStreaming={session.isStreaming}
                  activeStreams={session.activeStreams}
                  onSendMessage={session.sendMessage}
                  onMetadataSubmit={session.handleMetadataSubmit}
                  projectId={session.session?.projectId}
                  chatSessionId={session.session?.sessionId}
                  onAddFileUploadMessages={session.addFileUploadMessages}
                  startTextStreamOnly={session.startTextStreamOnly}
                  onStartUploadStream={session.startUploadStream}
                  processSSEMessage={session.processSSEMessage}
                  clearUploadStreaming={session.clearUploadStreaming}
                  onFailUploadStream={session.failUploadStream}
                  onAppendPPTArtifact={session.appendPPTArtifactMessage}
                  onAddUserMessageOnly={session.addUserMessageOnly}
                  onAddAssistantMessageOnly={session.addAssistantMessageOnly}
                  onCloseChat={() => setIsSideChatOpen(false)}
                />
              ) : (
                <div className="flex h-full items-center justify-center px-6 text-sm text-text-secondary">
                  Select an incident to open its chat panel.
                </div>
              )}
            </aside>
          ) : null}
        </div>
      </div>
    </CustomMessageProvider>
  );
};

export default AmsDashboardPage;
