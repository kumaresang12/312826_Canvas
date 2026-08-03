import React, { useCallback, useEffect, useRef, useState } from "react";

import { ChatPanel } from "@construct-ui/components/chat";
import { StepProgressEffects } from "../components/StepProgressEffects";
import {
  usePostCustomChatMessage,
} from "../api/session-api";
import { AmsIncidentDashboard } from "../components/dashboard/AmsIncidentDashboard";
import { CustomMessageProvider } from "../contexts/CustomMessageContext";
import { useAmsHydrationRequest } from "../hooks/useAmsHydrationRequest";
import { useSession } from "../hooks/useSession";
import type { SSEMessage } from "../hooks/useSSE";

const AmsDashboardPage: React.FC = () => {
  const [activeAmsChatId, setActiveAmsChatId] = useState<string | undefined>(
    undefined,
  );
  const [, setIsSideChatOpen] = useState(false);
  const [activeDashboardTab, setActiveDashboardTab] = useState<
    "dashboard" | "ask-ai"
  >("dashboard");
  const { chatSessionId, isNewRequest } = useAmsHydrationRequest();
  const postCustomChatMessage = usePostCustomChatMessage();

  const session = useSession({
    activeChatId: activeAmsChatId,
    isPrimary: true,
  });

  // Stable ref so the hydration effect always calls the latest resumeSession
  // without needing it in the dependency array.
  const resumeSessionRef = useRef(session.resumeSession);
  resumeSessionRef.current = session.resumeSession;

  // Stable ref so the remediation stream handler always calls the latest
  // processSSEMessage without being recreated on every render.
  const processSSERef = useRef<(event: SSEMessage) => void>(
    session.processSSEMessage,
  );
  processSSERef.current = session.processSSEMessage;

  // True from the moment remediation starts until the SSE stream fully completes.
  // Keeps ChatPanel in a loading/blocked state for the entire remediation run.
  const [isRemediationStreaming, setIsRemediationStreaming] = useState(false);

  // Chat ID of the active remediation — used to detect when useSession has
  // loaded the session so we can flush pre-buffered SSE events.
  const activeRemediationChatIdRef = useRef<string | null>(null);

  // Events that arrive before useSession has loaded the session are held here
  // and replayed as soon as the session becomes ready.
  const pendingEventsRef = useRef<SSEMessage[]>([]);

  // Ref so onEvent closures can read the current session ID without capturing.
  const sessionIdRef = useRef<string | undefined>(session.session?.sessionId);
  sessionIdRef.current = session.session?.sessionId;

  // Flush buffered events once the session for the active remediation loads.
  useEffect(() => {
    const sid = session.session?.sessionId;
    if (!sid || sid !== activeRemediationChatIdRef.current) return;
    const buffered = pendingEventsRef.current.splice(0);
    buffered.forEach((evt) => processSSERef.current(evt));
  }, [session.session?.sessionId]);

  useEffect(() => {
    if (!isNewRequest || !chatSessionId) return;
    setActiveAmsChatId(chatSessionId);
    setActiveDashboardTab("ask-ai");
    setIsSideChatOpen(true);
    // Re-fetch conversation history from DB so newly persisted messages
    // (e.g. the ITSM ack row logged on remediation_ack_logged) become visible.
    void resumeSessionRef.current(chatSessionId);
  }, [isNewRequest, chatSessionId]);

  // Called by AmsIncidentDashboard the moment the backend returns a chat_id
  // for a new remediation. Just opens the chat panel and resets per-remediation
  // tracking — we deliberately do NOT open a second SSE subscription here.
  // `AmsIncidentDashboard.handleRemediate` is already consuming the remediation
  // SSE stream; it forwards every raw event to `handleRemediationEvent` below,
  // so the chat panel sees the same events without us duplicating the
  // `/remediate/stream` connection.
  const handleRemediationStarted = useCallback((chatId: string) => {
    setActiveAmsChatId(chatId);
    setActiveDashboardTab("ask-ai");
    setIsSideChatOpen(true);
    setIsRemediationStreaming(true);

    activeRemediationChatIdRef.current = chatId;
    pendingEventsRef.current = [];
  }, []);

  // Pipe each raw event from the dashboard's remediation SSE stream into the
  // chat panel (via `processSSEMessage`). If the session isn't loaded yet,
  // buffer the event so the flush effect can replay it once useSession is
  // ready (same logic as the original duplicate subscription used).
  const handleRemediationEvent = useCallback((data: string) => {
    let parsed: SSEMessage;
    try {
      parsed = JSON.parse(data) as SSEMessage;
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    if (
      parsed.type !== "stream_start" &&
      parsed.type !== "content" &&
      parsed.type !== "stream_end" &&
      parsed.type !== "system_generated"
    ) {
      return;
    }
    const activeChatId = activeRemediationChatIdRef.current;
    if (!activeChatId) return;
    if (sessionIdRef.current !== activeChatId) {
      pendingEventsRef.current.push(parsed);
      return;
    }
    processSSERef.current(parsed);
  }, []);

  const handleRemediationComplete = useCallback(() => {
    setIsRemediationStreaming(false);
  }, []);

  const messages = session.session?.messages ?? [];
  const shouldShowSideChat = activeDashboardTab === "ask-ai";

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
                if (activeDashboardTab === "ask-ai") {
                  setIsSideChatOpen(true);
                }
              }}
              onActiveTabChange={(nextTab) => {
                setActiveDashboardTab(nextTab);
                setIsSideChatOpen(nextTab === "ask-ai");
              }}
              onRemediationStarted={handleRemediationStarted}
              onRemediationEvent={handleRemediationEvent}
              onRemediationComplete={handleRemediationComplete}
            />
          </div>
          {shouldShowSideChat ? (
            <aside className="h-full w-[420px] min-w-[360px] max-w-[520px] shrink-0 border-l border-border-light bg-bg-canvas">
              {activeAmsChatId ? (
                <ChatPanel
                  messages={messages}
                  isLoading={session.isLoading || isRemediationStreaming}
                  isStreaming={session.isStreaming || isRemediationStreaming}
                  activeStreams={
                    session.activeStreams + (isRemediationStreaming ? 1 : 0)
                  }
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
                  isTemplateNoEdit={false}
                  isTemplateReadOnly={false}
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

const AmsDashboardPageWithEffects: React.FC = () => (
  <StepProgressEffects>
    <AmsDashboardPage />
  </StepProgressEffects>
);

export default AmsDashboardPageWithEffects;
