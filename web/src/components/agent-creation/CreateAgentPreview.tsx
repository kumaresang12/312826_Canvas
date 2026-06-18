import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuRefreshCw } from "react-icons/lu";
import { MarkdownRenderer } from "../chat/MarkdownRenderer";
import { maskSecrets } from "../../chat/utils/secretMasking";
import { useSecureChatInput } from "../../chat/hooks/useSecureChatInput";
import SecretMaskedNotification from "../chat/SecretMaskedNotification";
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
}> = ({ agentName, agentDescription }) => {
  const { t } = useTranslation('emptyState');

  return (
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
          {t('agentPreview?.title')}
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
        {t('agentPreview?.greeting', { name: agentName })}
        {agentDescription && (
          <>
            <br />
            {agentDescription}
          </>
        )}
        <br />
        {t('agentPreview?.tryQuestion')}
      </p>
    </div>
  </div>
  );
};

const BuildingState: React.FC<{
  agentName: string;
  buildStep?: string | null;
  buildMessage?: string | null;
  timedOut?: boolean;
  onCheckStatus?: () => void;
  onRebuild?: () => void;
}> = ({ agentName, buildMessage, timedOut, onCheckStatus, onRebuild }) => {
  const { t } = useTranslation("status");
  const displayName = agentName || t("preparing?.yourAgent");

  return (
  <div className="flex flex-col items-center justify-center h-full gap-5 text-center px-6">
    <div
      className="w-14 h-14 rounded-full animate-spin"
      style={{
        background: "conic-gradient(from 0deg, #46AFB8, #D9A439, #46AFB8)",
        WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
        mask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
      }}
    />
    <div>
      <p className="text-sm font-medium text-text-primary">
        {t("preparing?.settingUpAgent", { name: displayName })}
      </p>
      <p className="shimmer-text text-xs font-medium mt-1 min-h-[1.25rem]">
        {timedOut
          ? t("build?.timedOut")
          : (buildMessage ?? t("build?.defaultMessage"))}
      </p>
    </div>
    {timedOut && (
      <div className="flex gap-2">
        {onCheckStatus && (
          <button
            type="button"
            onClick={onCheckStatus}
            className="h-9 px-4 rounded-lg text-sm font-medium text-white transition hover:opacity-90"
            style={{ background: "linear-gradient(135deg, #46AFB8, #D9A439)" }}
          >
            {t("build?.checkStatus")}
          </button>
        )}
        {onRebuild && (
          <button
            type="button"
            onClick={onRebuild}
            className="h-9 px-4 rounded-lg text-sm font-medium transition hover:opacity-90"
            style={{ background: "transparent", border: "1px solid #46AFB8", color: "#46AFB8" }}
          >
            {t("build?.retryBuild")}
          </button>
        )}
      </div>
    )}
  </div>
  );
};

const WarmingState: React.FC<{ agentName: string }> = ({ agentName }) => {
  const { t } = useTranslation("status");
  const displayName = agentName || t("preparing?.yourAgent");

  return (
  <div className="flex flex-col items-center justify-center h-full gap-5 text-center px-6">
    <div
      className="w-14 h-14 rounded-full animate-spin"
      style={{
        background: "conic-gradient(from 0deg, #46AFB8, #D9A439, #46AFB8)",
        WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
        mask: "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 0)",
      }}
    />
    <div>
      <p className="text-sm font-medium text-text-primary">
        {t("preparing?.startingUpAgent", { name: displayName })}
      </p>
      <p className="shimmer-text text-xs font-medium mt-1 min-h-[1.25rem]">
        {t("build?.almostReady")}
      </p>
    </div>
  </div>
  );
};

const FailedState: React.FC<{ error: string; onRebuild: () => void }> = ({
  error,
  onRebuild,
}) => {
  const { t } = useTranslation("status");

  return (
  <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
    <span className="text-3xl">⚠️</span>
    <p className="text-sm font-medium text-red-500">{t("build?.failed")}</p>
    <p className="text-xs text-text-secondary max-w-xs">{error}</p>
    <button
      type="button"
      onClick={onRebuild}
      className="mt-2 h-9 px-4 rounded-lg text-sm font-medium text-white transition hover:opacity-90"
      style={{ background: "linear-gradient(135deg, #46AFB8, #D9A439)" }}
    >
      {t("build?.retryBuild")}
    </button>
  </div>
  );
};

const ChatPanel: React.FC<{
  agentId: string;
  agentName: string;
  agentDescription?: string;
  messages: PreviewMessage[];
  isStreaming: boolean;
  isWarmingUp?: boolean;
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
  isWarmingUp,
  onNewMessages,
  onStreamingChange,
}) => {
  const { t: tAgentCreation } = useTranslation('agentCreation');
  const {
    displayValue: inputText,
    setDisplayValue: setInputText,
    resolveBeforeSend: resolveInputForSend,
    reset: resetInputText,
    notification: secretNotification,
    dismissNotification: dismissSecretNotification,
  } = useSecureChatInput("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionId = useRef(`preview-${agentId}-${Date.now()}`);
  const a2aContextIdRef = useRef<string | null>(null); // A2A contextId threaded across turns

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  };

  const sendMessage = useCallback(() => {
    const resolved = resolveInputForSend(inputText).trim();
    if (!resolved || isStreaming) return;

    const assistantMsgId = crypto.randomUUID();
    // Persist the masked (display) form in the chat history so the raw value
    // is never re-rendered later; the resolved form is only what we send.
    const userBubbleContent = inputText.trim();

    onNewMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: userBubbleContent },
      { id: assistantMsgId, role: "assistant", content: "", isStreaming: true },
    ]);

    resetInputText();
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    onStreamingChange(true);

    const controller = streamAgentChat(
      agentId,
      resolved,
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
      {
        a2aContextId: a2aContextIdRef.current ?? undefined,
        onA2AContext: (contextId) => { a2aContextIdRef.current = contextId; },
        history: messages
          .filter((m) => !m.isStreaming && m.content)
          .map((m) => ({ role: m.role, content: m.content })),
      },
    );

    abortRef.current = controller;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [
    inputText,
    isStreaming,
    agentId,
    onNewMessages,
    onStreamingChange,
    resolveInputForSend,
    resetInputText,
  ]);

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
                <div className="app-chat__message-text">{maskSecrets(msg.content)}</div>
              ) : (
                <div className="app-chat__message-content">
                  {msg.content ? (
                    <MarkdownRenderer content={msg.content} />
                  ) : msg.isStreaming ? (
                    <div className="app-chat__thinking-loader" aria-live="polite" aria-label={tAgentCreation('preview?.thinking')}>
                      <div className="app-chat__thinking-loader__spinner-wrapper">
                        <img src={loaderIcon} alt="" className="app-chat__thinking-loader__spinner-icon" />
                      </div>
                      <span className="app-chat__thinking-loader__text">{tAgentCreation('preview?.thinking')}</span>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {isWarmingUp && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.5rem 0.875rem",
            margin: "0 0.75rem 0.5rem",
            borderRadius: "0.5rem",
            background: "color-mix(in srgb, #46AFB8 12%, transparent)",
            border: "1px solid color-mix(in srgb, #46AFB8 35%, transparent)",
            fontSize: "0.75rem",
            color: "var(--color-text-secondary)",
          }}
          role="status"
          aria-live="polite"
        >
          <div
            className="animate-spin"
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              border: "2px solid #46AFB8",
              borderTopColor: "transparent",
              flexShrink: 0,
            }}
          />
          <span>
            {tAgentCreation('preview?.agentStartupNote')}
          </span>
        </div>
      )}

      <div className="agent-preview__mini-chat-input">
        <div className={`chatTextareaContainer${canSend ? " active" : ""}`}>
          <textarea
            ref={textareaRef}
            className="chatTextarea"
            placeholder={tAgentCreation('preview?.messagePlaceholder', { name: agentName })}
            value={inputText}
            rows={1}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={isStreaming}
          />
          <SecretMaskedNotification
            event={secretNotification}
            onDismiss={dismissSecretNotification}
            className="mx-3 mt-1 self-start"
          />
          <div className="chatUtilityRow">
            <div className="rightUtilities">
              <button
                type="button"
                className={`bubbleIcon sendBtn${canSend ? " active" : ""}`}
                onClick={sendMessage}
                disabled={!canSend}
                aria-label={tAgentCreation('preview?.sendMessageAria')}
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
  buildTimedOut?: boolean;
  lambdaWarming?: boolean;
  onRebuild?: () => void;
  onCheckStatus?: () => void;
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
  buildTimedOut,
  lambdaWarming,
  onRebuild,
  onCheckStatus,
  hasChanges,
  onRebuildWithChanges,
}) => {
  const { t: tAgentCreation } = useTranslation('agentCreation');
  const storageKey = agentId ? `canvas:preview-chat:${agentId}` : null;

  const [messages, setMessages] = useState<PreviewMessage[]>(() => {
    if (!storageKey) return [];
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as PreviewMessage[]) : [];
    } catch {
      return [];
    }
  });
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatKey, setChatKey] = useState(0);

  // Reload messages when the active agent changes (different agentId => different chat).
  useEffect(() => {
    if (!storageKey) {
      setMessages([]);
      return;
    }
    try {
      const raw = sessionStorage.getItem(storageKey);
      setMessages(raw ? (JSON.parse(raw) as PreviewMessage[]) : []);
    } catch {
      setMessages([]);
    }
  }, [storageKey]);

  // Persist messages on change. Strip isStreaming so a refresh mid-stream
  // doesn't restore a half-streamed message as "still streaming".
  useEffect(() => {
    if (!storageKey) return;
    try {
      const persistable = messages.map(({ isStreaming: _ignored, ...rest }) => rest);
      sessionStorage.setItem(storageKey, JSON.stringify(persistable));
    } catch {
      /* sessionStorage quota or disabled — ignore */
    }
  }, [messages, storageKey]);

  const agentName = agentState.agentName.trim() || tAgentCreation('preview?.yourAgent');

  const handleClearChat = () => {
    setMessages([]);
    setIsStreaming(false);
    setChatKey((k) => k + 1);
    if (storageKey) {
      try {
        sessionStorage.removeItem(storageKey);
      } catch {
        /* ignore */
      }
    }
  };

  return (
    <div className="agent-preview">
      {/* Header */}
      <div className="agent-preview__header">
        <h3 className="justify-start text-indigo-950 dark:text-[#F8FAFC] text-lg font-medium font-['Inter']">
          {tAgentCreation('preview?.title')}
        </h3>
        <p className="agent-preview__subtitle">
          {/* {buildStatus === "ready"
            ? "Your agent is live on Bedrock. Chat with it below before publishing."
            : buildStatus === "building"
            ? "Setting up your agent on AWS Bedrock — this takes 1–2 minutes…"
            : buildStatus === "failed"
            ? "Agent setup failed. Retry to try again."
            : "Preparing agent…"} */}
          {tAgentCreation('preview?.subtitle')}
        </p>
      </div>

      {/* Chat card */}
      <div className="agent-preview__card">
        <div className="agent-preview__card-header">
          <span className="justify-start text-gray-800 dark:text-[#E5E7EB] text-base font-medium font-['Inter'] leading-7">
            {tAgentCreation('preview?.liveTestLabel', { name: agentName })}
          </span>
          {buildStatus === "ready" && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              {hasChanges && onRebuildWithChanges && (
                <button
                  type="button"
                  className="agent-preview__clear-btn"
                  onClick={onRebuildWithChanges}
                  disabled={isStreaming}
                  aria-label={tAgentCreation('preview?.rebuildAria')}
                  style={{ background: "linear-gradient(135deg, #46AFB8, #D9A439)", color: "#fff", border: "none" }}
                  title={tAgentCreation('preview?.rebuildTitle')}
                >
                  <LuRefreshCw size={14} aria-hidden />
                  {tAgentCreation('preview?.rebuild')}
                </button>
              )}
              <button
                type="button"
                className="agent-preview__clear-btn"
                onClick={handleClearChat}
                disabled={isStreaming || messages.length === 0}
                aria-label={tAgentCreation('preview?.clearChatAria')}
              >
                <LuRefreshCw size={14} aria-hidden />
                {tAgentCreation('preview?.clearChat')}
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
              timedOut={buildTimedOut}
              onCheckStatus={onCheckStatus}
              onRebuild={onRebuild}
            />
          )}
          {buildStatus === "warming" && (
            <WarmingState agentName={agentName} />
          )}
          {buildStatus === "failed" && (
            <FailedState
              error={buildError ?? tAgentCreation('preview?.unexpectedError')}
              onRebuild={onRebuild ?? (() => {})}
            />
          )}
          {buildStatus === "ready" && agentId && (
            <ChatPanel
              key={chatKey}
              agentId={agentId}
              agentName={agentName}
              agentDescription={agentState.agentDescription}
              messages={messages}
              isStreaming={isStreaming}
              isWarmingUp={lambdaWarming}
              onNewMessages={setMessages}
              onStreamingChange={setIsStreaming}
            />
          )}
          {buildStatus === "idle" && (
            <div className="flex items-center justify-center h-full text-sm text-text-secondary">
              {tAgentCreation('preview?.initializing')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateAgentPreview;
