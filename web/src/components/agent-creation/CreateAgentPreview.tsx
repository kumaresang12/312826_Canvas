import React, { useCallback, useRef, useState } from "react";
import { LuRefreshCw } from "react-icons/lu";
import { MarkdownRenderer } from "../chat/MarkdownRenderer";
import sendIcon from "../../icons/send.svg";
import loaderIcon from "../../icons/loader.svg";
import { img } from "../../utils/assets";

const JOURNEY_LOADER_ICON = img("journey-loader-text.svg");
import type { AgentCreationState } from "./types";
import type { PreviewBuildStatus } from "./CreateAgentPage";
import { streamAgentChat } from "../../api/agent-api";

interface PreviewMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

const PreviewEmptyState: React.FC<{
  agentName: string;
  agentDescription?: string;
}> = ({ agentName, agentDescription }) => (
  <div
    style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        padding: "2rem",
        maxWidth: 420,
      }}
    >
      <div
        style={{
          position: "relative",
          width: 100,
          height: 100,
          // marginBottom: "1rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <img
          src={JOURNEY_LOADER_ICON}
          alt=""
          aria-hidden="true"
          style={{ width: 100, height: 100, objectFit: "contain" }}
        />
        <h2
          style={{
            position: "absolute",
            margin: 0,
            fontFamily: "Inter, sans-serif",
            fontSize: "1.25rem",
            fontWeight: 700,
            lineHeight: 1.25,
            color: "var(--color-text-primary)",
            whiteSpace: "nowrap",
          }}
        >
          Preview Agent
        </h2>
      </div>
      <p
        style={{
          margin: 0,
          fontFamily: "Inter, sans-serif",
          fontSize: "0.9rem",
          fontWeight: 400,
          lineHeight: 1.6,
          color: "var(--color-text-secondary)",
        }}
      >
        Hello! I&apos;m your {agentName}.
        {agentDescription && (
          <>
            <br />
            {agentDescription}
          </>
        )}
        <br />
        Try asking me a question!
      </p>
    </div>
  </div>
);

const STEP_PROGRESS: Record<string, number> = {
  "1/4": 15,
  "2/4": 35,
  "3/4": 65,
  "4/4": 85,
};

const getProgress = (step: string | null | undefined, message: string | null | undefined): number => {
  if (!step) return 5;
  const base = STEP_PROGRESS[step] ?? 10;
  if (message?.toLowerCase().includes("almost")) return 95;
  return base;
};

const BuildingState: React.FC<{
  agentName: string;
  buildStep?: string | null;
  buildMessage?: string | null;
}> = ({ agentName, buildStep, buildMessage }) => {
  const progress = getProgress(buildStep, buildMessage);
  const stepLabel = buildStep ? `Step ${buildStep}` : null;

  return (
    <div className="flex flex-col items-center justify-center h-full gap-5 text-center px-6">
      {/* Gradient spinner */}
      <div
        className="w-14 h-14 rounded-full animate-spin"
        style={{
          background: "conic-gradient(from 0deg, #46AFB8, #D9A439, #46AFB8)",
          WebkitMask:
            "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
          mask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
        }}
      />

      <div>
        <p className="text-sm font-medium text-text-primary">
          Setting up <span className="font-semibold">{agentName || "your agent"}</span>…
        </p>
        <p className="text-xs text-text-secondary mt-1 min-h-[1.25rem] transition-all duration-300">
          {buildMessage ?? "This usually takes 1–2 minutes."}
        </p>
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-xs">
        <div className="flex justify-between items-center mb-1">
          {stepLabel && (
            <span className="text-xs text-text-secondary">{stepLabel}</span>
          )}
          <span className="text-xs text-text-secondary ml-auto">{progress}%</span>
        </div>
        <div
          className="w-full h-1.5 rounded-full overflow-hidden"
          style={{ background: "rgba(70,175,184,0.15)" }}
        >
          <div
            className="h-full rounded-full transition-all duration-700 ease-out"
            style={{
              width: `${progress}%`,
              background: "linear-gradient(90deg, #46AFB8, #D9A439)",
            }}
          />
        </div>
      </div>
    </div>
  );
};

const FailedState: React.FC<{ error: string; onRebuild: () => void }> = ({
  error,
  onRebuild,
}) => (
  <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
    <span className="text-3xl">⚠️</span>
    <p className="text-sm font-medium text-red-500">Build failed</p>
    <p className="text-xs text-text-secondary max-w-xs">{error}</p>
    <button
      type="button"
      onClick={onRebuild}
      className="mt-2 h-9 px-4 rounded-lg text-sm font-medium text-white transition hover:opacity-90"
      style={{ background: "linear-gradient(135deg, #46AFB8, #D9A439)" }}
    >
      Retry Build
    </button>
  </div>
);

const ChatPanel: React.FC<{
  agentId: string;
  agentName: string;
  agentDescription?: string;
  messages: PreviewMessage[];
  isStreaming: boolean;
  onNewMessages: (
    updater: (prev: PreviewMessage[]) => PreviewMessage[],
  ) => void;
  onStreamingChange: (s: boolean) => void;
}> = ({
  agentId,
  agentName,
  agentDescription,
  messages,
  isStreaming,
  onNewMessages,
  onStreamingChange,
}) => {
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionId = useRef(`preview-${agentId}-${Date.now()}`);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  };

  const sendMessage = useCallback(() => {
    const text = inputText.trim();
    if (!text || isStreaming) return;

    const assistantMsgId = crypto.randomUUID();

    onNewMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text },
      { id: assistantMsgId, role: "assistant", content: "", isStreaming: true },
    ]);

    setInputText("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onStreamingChange(true);

    const controller = streamAgentChat(
      agentId,
      text,
      sessionId.current,
      (chunk) => {
        onNewMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: m.content + chunk } : m,
          ),
        );
      },
      () => {
        abortRef.current = null;
        onStreamingChange(false);
        onNewMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, isStreaming: false } : m,
          ),
        );
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      },
      (err) => {
        abortRef.current = null;
        onStreamingChange(false);
        onNewMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: m.content || `_Error: ${err}_`,
                  isStreaming: false,
                }
              : m,
          ),
        );
      },
    );

    abortRef.current = controller;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [inputText, isStreaming, agentId, onNewMessages, onStreamingChange]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const canSend = inputText.trim().length > 0 && !isStreaming;

  return (
    <div className="agent-preview__mini-chat">
      <div className="agent-preview__mini-chat-messages app-chat__messages">
        {messages.length === 0 ? (
          <PreviewEmptyState
            agentName={agentName}
            agentDescription={agentDescription}
          />
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === "user"
                  ? "app-chat__message app-chat__message--user"
                  : "app-chat__message app-chat__message--assistant"
              }
            >
              {msg.role === "user" ? (
                <div className="app-chat__message-text">{msg.content}</div>
              ) : (
                <div className="app-chat__message-content">
                  {msg.content ? (
                    <MarkdownRenderer content={msg.content} />
                  ) : msg.isStreaming ? (
                    <div className="app-chat__thinking-loader" aria-live="polite" aria-label="Thinking…">
                      <div className="app-chat__thinking-loader__spinner-wrapper">
                        <img src={loaderIcon} alt="" className="app-chat__thinking-loader__spinner-icon" />
                      </div>
                      <span className="app-chat__thinking-loader__text">Thinking…</span>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="agent-preview__mini-chat-input">
        <div className={`chatTextareaContainer${canSend ? " active" : ""}`}>
          <textarea
            ref={textareaRef}
            className="chatTextarea"
            placeholder={`Message ${agentName}…`}
            value={inputText}
            rows={1}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
          />
          <div className="chatUtilityRow">
            <div className="rightUtilities">
              <button
                type="button"
                className={`bubbleIcon sendBtn${canSend ? " active" : ""}`}
                onClick={sendMessage}
                disabled={!canSend}
                aria-label="Send message"
              >
                <img
                  src={sendIcon}
                  className="sendIcon"
                  width={10}
                  height={14}
                  alt=""
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CreateAgentPreviewProps {
  agentState: AgentCreationState;
  agentId: string | null;
  buildStatus: PreviewBuildStatus;
  buildError?: string | null;
  buildStep?: string | null;
  buildMessage?: string | null;
  onRebuild?: () => void;
  hasChanges?: boolean;
  onRebuildWithChanges?: () => void;
}

const CreateAgentPreview: React.FC<CreateAgentPreviewProps> = ({
  agentState,
  agentId,
  buildStatus,
  buildError,
  buildStep,
  buildMessage,
  onRebuild,
  hasChanges,
  onRebuildWithChanges,
}) => {
  const [messages, setMessages] = useState<PreviewMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const agentName = agentState.agentName.trim() || "Your Agent";

  const handleClearChat = () => {
    setMessages([]);
    setIsStreaming(false);
  };

  return (
    <div className="agent-preview">
      {/* Header */}
      <div className="agent-preview__header">
        <h3 className="justify-start text-indigo-950 dark:text-[#F8FAFC] text-lg font-medium font-['Inter']">
          Preview Your Agent
        </h3>
        <p className="agent-preview__subtitle">
          {/* {buildStatus === "ready"
            ? "Your agent is live on Bedrock. Chat with it below before publishing."
            : buildStatus === "building"
            ? "Setting up your agent on AWS Bedrock — this takes 1–2 minutes…"
            : buildStatus === "failed"
            ? "Agent setup failed. Retry to try again."
            : "Preparing agent…"} */}
          Chat with your agent live using the instructions you defined. Refine before publishing.
        </p>
      </div>

      {/* Chat card */}
      <div className="agent-preview__card">
        <div className="agent-preview__card-header">
          <span className="justify-start text-gray-800 dark:text-[#E5E7EB] text-base font-medium font-['Inter'] leading-7">
            {agentName} - Live Test
          </span>
          {buildStatus === "ready" && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              {hasChanges && onRebuildWithChanges && (
                <button
                  type="button"
                  className="agent-preview__clear-btn"
                  onClick={onRebuildWithChanges}
                  disabled={isStreaming}
                  aria-label="Rebuild agent with latest changes"
                  style={{ background: "linear-gradient(135deg, #46AFB8, #D9A439)", color: "#fff", border: "none" }}
                  title="You have unsaved changes — rebuild to apply them"
                >
                  <LuRefreshCw size={14} aria-hidden />
                  Rebuild
                </button>
              )}
              <button
                type="button"
                className="agent-preview__clear-btn"
                onClick={handleClearChat}
                disabled={isStreaming || messages.length === 0}
                aria-label="Clear chat"
              >
                <LuRefreshCw size={14} aria-hidden />
                Clear Chat
              </button>
            </div>
          )}
        </div>

        <div className="agent-preview__chat-body">
          {buildStatus === "building" && (
            <BuildingState
              agentName={agentName}
              buildStep={buildStep}
              buildMessage={buildMessage}
            />
          )}
          {buildStatus === "failed" && (
            <FailedState
              error={buildError ?? "An unexpected error occurred."}
              onRebuild={onRebuild ?? (() => {})}
            />
          )}
          {buildStatus === "ready" && agentId && (
            <ChatPanel
              agentId={agentId}
              agentName={agentName}
              agentDescription={agentState.agentDescription}
              messages={messages}
              isStreaming={isStreaming}
              onNewMessages={setMessages}
              onStreamingChange={setIsStreaming}
            />
          )}
          {buildStatus === "idle" && (
            <div className="flex items-center justify-center h-full text-sm text-text-secondary">
              Initialising…
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateAgentPreview;
