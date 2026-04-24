import React, { useCallback, useEffect, useRef, useState } from "react";
import { LuRefreshCw } from "react-icons/lu";
import { getAccessToken } from "../../auth/authUtils";
import { API_BASE_URL, useCreateChatSession } from "../../api/session-api";
import { MarkdownRenderer } from "../chat/MarkdownRenderer";
import { img } from "../../utils/assets";
import sendIcon from "../../icons/send.svg";
import type { AgentCreationState } from "./types";

const JOURNEY_LOADER_BG = img("journey-loader-text.svg");

// ── Types ────────────────────────────────────────────────────────────────────

interface PreviewMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

// ── Preview empty state ──────────────────────────────────────────────────────

const PreviewEmptyState: React.FC = () => (
  <div
    className="agent-preview-empty journey-flow-view--empty"
    style={{ backgroundImage: `url(${JOURNEY_LOADER_BG})` }}
  >
    <div className="journey-flow-empty__content">
      <h2 className="journey-flow-empty__title">Preview Agent</h2>
      <p className="journey-flow-empty__subtitle agent-preview-empty__subtitle">
        Hello! I&apos;m your Research Assistant. I can help you analyze data,
        summarize reports, and find insights. Try asking me a question!
      </p>
    </div>
  </div>
);

// ── Mini chat panel ──────────────────────────────────────────────────────────

const PreviewMiniChat: React.FC<{
  chatId: string;
  messages: PreviewMessage[];
  isStreaming: boolean;
  onNewMessages: (updater: (prev: PreviewMessage[]) => PreviewMessage[]) => void;
  onStreamingChange: (streaming: boolean) => void;
}> = ({ chatId, messages, isStreaming, onNewMessages, onStreamingChange }) => {
  const [inputText, setInputText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  };

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (!text || isStreaming) return;

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();

    // Add user message immediately
    onNewMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: text },
      { id: assistantMsgId, role: "assistant", content: "", isStreaming: true },
    ]);

    setInputText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    onStreamingChange(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = getAccessToken();
      const response = await fetch(
        `${API_BASE_URL}/v1/chat-sessions/${chatId}/stream`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: text,
            model: "bedrock-claude-sonnet-4-5",
          }),
          signal: controller.signal,
        },
      );

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ") || line.trim() === "data: [DONE]") {
            continue;
          }
          try {
            const data = JSON.parse(line.slice(6)) as {
              type: string;
              content?: string;
            };
            if (data.type === "content" && data.content) {
              onNewMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: m.content + data.content }
                    : m,
                ),
              );
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        onNewMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: m.content || "_Failed to get a response._" }
              : m,
          ),
        );
      }
    } finally {
      abortRef.current = null;
      onStreamingChange(false);
      // Mark assistant message as no longer streaming
      onNewMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId ? { ...m, isStreaming: false } : m,
        ),
      );
    }
  }, [inputText, isStreaming, chatId, onNewMessages, onStreamingChange]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  };

  const canSend = inputText.trim().length > 0 && !isStreaming;

  return (
    <div className="agent-preview__mini-chat">
      {/* Messages area */}
      <div className="agent-preview__mini-chat-messages app-chat__messages">
        {messages.length === 0 ? (
          <PreviewEmptyState />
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
                    <span className="app-chat__thinking-dots">
                      <span /><span /><span />
                    </span>
                  ) : null}
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="agent-preview__mini-chat-input">
        <div className={`chatTextareaContainer${canSend ? " active" : ""}`}>
          <textarea
            ref={textareaRef}
            className="chatTextarea"
            placeholder="Ask anything"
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
                onClick={() => void sendMessage()}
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

// ── Main component ───────────────────────────────────────────────────────────

interface CreateAgentPreviewProps {
  agentState: AgentCreationState;
}

const CreateAgentPreview: React.FC<CreateAgentPreviewProps> = ({
  agentState,
}) => {
  const createChatSession = useCreateChatSession();

  const [chatId, setChatId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [messages, setMessages] = useState<PreviewMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const initSession = useCallback(async () => {
    if (isCreating) return;
    setIsCreating(true);
    setMessages([]);
    try {
      const res = await createChatSession();
      if (isMountedRef.current) {
        setChatId(res.chat_id);
      }
    } catch {
      // silently fail
    } finally {
      if (isMountedRef.current) setIsCreating(false);
    }
  }, [createChatSession, isCreating]);

  useEffect(() => {
    void initSession();
  }, []);

  const handleClearChat = useCallback(() => {
    setChatId(null);
    setMessages([]);
    setIsStreaming(false);
    void initSession();
  }, [initSession]);

  const agentName = agentState.agentName.trim() || "Research Assistant";

  return (
    <div className="agent-preview">
      {/* Outer header */}
      <div className="agent-preview__header">
        <h3 className="justify-start text-indigo-950 dark:text-[#F8FAFC] text-lg font-medium font-['Inter']">
          Preview Your Agent
        </h3>
        <p className="agent-preview__subtitle">
          Chat with your agent live using the instructions you defined. Refine
          before publishing.
        </p>
      </div>

      {/* Chat card */}
      <div className="agent-preview__card">
        {/* Card header */}
        <div className="agent-preview__card-header">
          <span className="justify-start text-gray-800 dark:text-[#E5E7EB] text-base font-medium font-['Inter'] leading-7">
            {agentName} - Live Test
          </span>
          <button
            type="button"
            className="agent-preview__clear-btn"
            onClick={handleClearChat}
            disabled={isCreating || isStreaming}
            aria-label="Clear chat"
          >
            <LuRefreshCw size={14} aria-hidden />
            Clear Chat
          </button>
        </div>

        {/* Chat body */}
        <div className="agent-preview__chat-body">
          {isCreating || !chatId ? (
            <PreviewEmptyState />
          ) : (
            <PreviewMiniChat
              key={chatId}
              chatId={chatId}
              messages={messages}
              isStreaming={isStreaming}
              onNewMessages={setMessages}
              onStreamingChange={setIsStreaming}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateAgentPreview;
