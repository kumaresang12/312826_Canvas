import React, { useCallback, useEffect, useRef, useState } from "react";
import { LuRefreshCw } from "react-icons/lu";
import { useSession } from "../../hooks/useSession";
import type { ChatMessage } from "../../hooks/useSession";
import { useCreateChatSession } from "../../api/session-api";
import ChatPanel from "../ChatPanel";
import { img } from "../../utils/assets";
import type { AgentCreationState } from "./types";

const JOURNEY_LOADER_BG = img("journey-loader-text.svg");

// ── Types mirroring AppShell's SessionWorker pattern ────────────────────────

type SessionWorkerData = {
  messages: ChatMessage[];
  isLoading: boolean;
  isStreaming: boolean;
  activeStreams: number;
};

type SessionWorkerActions = {
  sendMessage: ReturnType<typeof useSession>["sendMessage"];
  handleMetadataSubmit: ReturnType<typeof useSession>["handleMetadataSubmit"];
  addFileUploadMessages: ReturnType<typeof useSession>["addFileUploadMessages"];
  startTextStreamOnly: ReturnType<typeof useSession>["startTextStreamOnly"];
  startUploadStream: ReturnType<typeof useSession>["startUploadStream"];
  processSSEMessage: ReturnType<typeof useSession>["processSSEMessage"];
  clearUploadStreaming: ReturnType<typeof useSession>["clearUploadStreaming"];
  failUploadStream: ReturnType<typeof useSession>["failUploadStream"];
  appendPPTArtifactMessage: ReturnType<typeof useSession>["appendPPTArtifactMessage"];
  addUserMessageOnly: ReturnType<typeof useSession>["addUserMessageOnly"];
};

// ── Preview Session Worker (keeps useSession out of conditional rendering) ───

const PreviewWorker: React.FC<{
  chatId: string;
  onUpdate: (data: SessionWorkerData, actions: SessionWorkerActions) => void;
}> = ({ chatId, onUpdate }) => {
  const worker = useSession({ activeChatId: chatId, isPrimary: false });

  // Expose data + actions to parent via callback
  useEffect(() => {
    const messages = worker.session?.messages ?? [];
    onUpdate(
      {
        messages,
        isLoading: worker.isLoading,
        isStreaming: worker.isStreaming,
        activeStreams: worker.activeStreams,
      },
      {
        sendMessage: worker.sendMessage,
        handleMetadataSubmit: worker.handleMetadataSubmit,
        addFileUploadMessages: worker.addFileUploadMessages,
        startTextStreamOnly: worker.startTextStreamOnly,
        startUploadStream: worker.startUploadStream,
        processSSEMessage: worker.processSSEMessage,
        clearUploadStreaming: worker.clearUploadStreaming,
        failUploadStream: worker.failUploadStream,
        appendPPTArtifactMessage: worker.appendPPTArtifactMessage,
        addUserMessageOnly: worker.addUserMessageOnly,
      },
    );
  }, [
    onUpdate,
    worker.session,
    worker.isLoading,
    worker.isStreaming,
    worker.activeStreams,
    worker.sendMessage,
    worker.handleMetadataSubmit,
    worker.addFileUploadMessages,
    worker.startTextStreamOnly,
    worker.startUploadStream,
    worker.processSSEMessage,
    worker.clearUploadStreaming,
    worker.failUploadStream,
    worker.appendPPTArtifactMessage,
    worker.addUserMessageOnly,
  ]);

  return null;
};

// ── Preview empty state ──────────────────────────────────────────────────────

const PreviewEmptyState: React.FC<{ agentName: string }> = ({ agentName }) => (
  <div
    className="agent-preview-empty journey-flow-view--empty"
    style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
  >
    <div className="journey-flow-empty__content">
      <h2 className="journey-flow-empty__title">Preview Agent</h2>
      <p className="journey-flow-empty__subtitle agent-preview-empty__subtitle">
        Hello! I&apos;m your Research Assistant. I can help you analyze data, summarize
        reports, and find insights. Try asking me a question!
      </p>
    </div>
  </div>
);

// ── Main component ───────────────────────────────────────────────────────────

interface CreateAgentPreviewProps {
  agentState: AgentCreationState;
}

const CreateAgentPreview: React.FC<CreateAgentPreviewProps> = ({
  agentState,
}) => {
  const createChatSession = useCreateChatSession();

  const [previewChatId, setPreviewChatId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [sessionData, setSessionData] = useState<SessionWorkerData>({
    messages: [],
    isLoading: false,
    isStreaming: false,
    activeStreams: 0,
  });
  const actionsRef = useRef<SessionWorkerActions | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Create a fresh chat session when the preview step is first shown
  const initSession = useCallback(async () => {
    if (isCreating) return;
    setIsCreating(true);
    setSessionData({ messages: [], isLoading: false, isStreaming: false, activeStreams: 0 });
    try {
      const res = await createChatSession();
      if (isMountedRef.current) {
        setPreviewChatId(res.chat_id);
      }
    } catch {
      // silently fail — the chat UI will just stay in loading state
    } finally {
      if (isMountedRef.current) {
        setIsCreating(false);
      }
    }
  }, [createChatSession, isCreating]);

  // Boot on first mount
  useEffect(() => {
    void initSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Clear Chat" — create a brand-new isolated session
  const handleClearChat = useCallback(() => {
    setPreviewChatId(null); // unmount PreviewWorker (cleans up the old session)
    void initSession();
  }, [initSession]);

  const handleWorkerUpdate = useCallback(
    (data: SessionWorkerData, actions: SessionWorkerActions) => {
      setSessionData(data);
      actionsRef.current = actions;
    },
    [],
  );

  const agentName = agentState.agentName.trim() || "Research Assistant";

  const previewEmptyState = <PreviewEmptyState agentName={agentName} />;

  return (
    <div className="agent-preview">
      {/* Outer header */}
      <div className="agent-preview__header">
        <h2 className="agent-preview__title">Preview Your Agent</h2>
        <p className="agent-preview__subtitle">
          Chat with your agent live using the instructions you defined. Refine
          before publishing.
        </p>
      </div>

      {/* Chat card */}
      <div className="agent-preview__card">
        {/* Card header */}
        <div className="agent-preview__card-header">
          <span className="agent-preview__card-title">
            Research Assistant &ndash; Live Test
          </span>
          <button
            type="button"
            className="agent-preview__clear-btn"
            onClick={handleClearChat}
            disabled={isCreating}
            aria-label="Clear chat"
          >
            <LuRefreshCw size={14} aria-hidden />
            Clear Chat
          </button>
        </div>

        {/* Chat body: session worker + chat panel */}
        <div className="agent-preview__chat-body">
          {/* Session worker (invisible – manages useSession) */}
          {previewChatId && (
            <PreviewWorker
              key={previewChatId}
              chatId={previewChatId}
              onUpdate={handleWorkerUpdate}
            />
          )}

          {/* Actual chat UI */}
          <div className="agent-preview__chat-panel-wrapper">
            <ChatPanel
              messages={sessionData.messages}
              isLoading={isCreating || (!previewChatId && sessionData.isLoading)}
              isStreaming={sessionData.isStreaming}
              activeStreams={sessionData.activeStreams}
              chatSessionId={previewChatId ?? undefined}
              onSendMessage={actionsRef.current?.sendMessage}
              onMetadataSubmit={actionsRef.current?.handleMetadataSubmit}
              onAddFileUploadMessages={actionsRef.current?.addFileUploadMessages}
              startTextStreamOnly={actionsRef.current?.startTextStreamOnly}
              onStartUploadStream={actionsRef.current?.startUploadStream}
              processSSEMessage={actionsRef.current?.processSSEMessage}
              clearUploadStreaming={actionsRef.current?.clearUploadStreaming}
              onFailUploadStream={actionsRef.current?.failUploadStream}
              onAppendPPTArtifact={actionsRef.current?.appendPPTArtifactMessage}
              onAddUserMessageOnly={actionsRef.current?.addUserMessageOnly}
              showEmptyStateMessage={false}
              isAgentCreationTab={false}
              previewEmptyState={previewEmptyState}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateAgentPreview;
