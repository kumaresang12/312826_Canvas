import React, { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { LuArrowLeft, LuArrowUp, LuMic, LuPlus, LuChevronDown } from "react-icons/lu";
import { streamAgentChat } from "../../../api/agent-api";
import type { PreviewBuildStatus } from "./CreateAgentPage";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

export interface TryAgentScreenProps {
  agentName: string;
  agentIcon?: string;
  agentId: string | null;
  buildStatus: PreviewBuildStatus;
  onBack: () => void;
}

type ActiveTab = "chat" | "eval";

const GREETING_TEXT =
  "Hi \u2014 I\u2019m your agent. I can help you with your task. What would you like to start with?";

const GREETING: ChatMessage = {
  id: "greeting",
  role: "assistant",
  content: GREETING_TEXT,
};

// ── Avatar ─────────────────────────────────────────────────────────────────────

const AgentAvatar: React.FC<{ letter: string }> = ({ letter }) => (
  <div className="try-agent__avatar" aria-hidden="true">
    {letter}
  </div>
);

// ── Individual chat bubble ─────────────────────────────────────────────────────

const ChatBubble: React.FC<{ message: ChatMessage }> = ({ message }) => {
  if (message.role === "user") {
    return (
      <div className="try-agent__bubble try-agent__bubble--user">
        <span className="try-agent__bubble-user-text">{message.content}</span>
      </div>
    );
  }

  return (
    <div className="try-agent__bubble try-agent__bubble--assistant">
      <div className={`try-agent__bubble-assistant-text${message.isStreaming ? " try-agent__bubble-assistant-text--streaming" : ""}`}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {message.content}
        </ReactMarkdown>
        {message.isStreaming && <span className="try-agent__cursor" aria-hidden="true" />}
      </div>
    </div>
  );
};

// ── Main component ─────────────────────────────────────────────────────────────

const TryAgentScreen: React.FC<TryAgentScreenProps> = ({
  agentName,
  agentIcon: _agentIcon,
  agentId,
  buildStatus,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([GREETING]);
  const [inputText, setInputText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const sessionId = useRef<string>(crypto.randomUUID());
  const a2aContextId = useRef<string | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const agentLetter = (agentName || "A").charAt(0).toUpperCase();

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Abort any in-flight stream on unmount
  useEffect(() => () => { abortRef.current?.abort(); }, []);

  const canSend =
    inputText.trim().length > 0 &&
    !isStreaming &&
    !!agentId;

  const sendMessage = useCallback(() => {
    if (!canSend || !agentId) return;

    const userText = inputText.trim();
    const assistantId = crypto.randomUUID();

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: userText },
      { id: assistantId, role: "assistant", content: "", isStreaming: true },
    ]);
    setInputText("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setIsStreaming(true);

    const controller = streamAgentChat(
      agentId,
      userText,
      sessionId.current,
      (chunk) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + chunk } : m,
          ),
        );
      },
      () => {
        abortRef.current = null;
        setIsStreaming(false);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, isStreaming: false } : m,
          ),
        );
      },
      (err) => {
        abortRef.current = null;
        setIsStreaming(false);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `Error: ${err}`, isStreaming: false }
              : m,
          ),
        );
      },
      {
        a2aContextId: a2aContextId.current,
        onA2AContext: (ctxId) => { a2aContextId.current = ctxId; },
      },
    );

    abortRef.current = controller;
  }, [canSend, agentId, inputText]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    // Auto-grow
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
  };

  // ── Placeholder content for Eval suite tab ────────────────────────────────

  const renderEvalSuite = () => (
    <div className="try-agent__eval-placeholder">
      <p>Eval suite is coming soon.</p>
    </div>
  );

  // ── Input status hint ─────────────────────────────────────────────────────

  const inputHint = !agentId ? "Save your agent first to start chatting." : undefined;

  return (
    <div className="try-agent">

      {/* ── Row 1: Back navigation ─────────────────────────────────────────── */}
      <div className="try-agent__nav">
        <button type="button" className="try-agent__back-btn" onClick={onBack}>
          <LuArrowLeft size={14} />
          Back to builder
        </button>
      </div>

      {/* ── Row 2: Agent identity + tabs ──────────────────────────────────── */}
      <div className="try-agent__header">
        <div className="try-agent__header-left">
          <AgentAvatar letter={agentLetter} />
          <h2 className="try-agent__title">Try this agent</h2>
        </div>
        <div className="try-agent__tabs" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === "chat"}
            className={`try-agent__tab${activeTab === "chat" ? " try-agent__tab--active" : ""}`}
            onClick={() => setActiveTab("chat")}
          >
            Chat
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "eval"}
            className={`try-agent__tab${activeTab === "eval" ? " try-agent__tab--active" : ""}`}
            onClick={() => setActiveTab("eval")}
          >
            Eval suite
          </button>
        </div>
      </div>

      {/* ── Body ──────────────────────────────────────────────────────────── */}
      <div className="try-agent__body">
        {/* Decorative background orb */}
        <div className="try-agent__bg-orb" aria-hidden="true" />

        {activeTab === "eval" ? (
          renderEvalSuite()
        ) : (
          <>
            {/* Messages */}
            <div className="try-agent__messages" role="log" aria-live="polite">
              {messages.map((msg) => (
                msg.id === "greeting" ? (
                  <p key={msg.id} className="try-agent__greeting">
                    {msg.content}
                  </p>
                ) : (
                  <ChatBubble key={msg.id} message={msg} />
                )
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Floating input */}
            <div className="try-agent__input-wrap">
              {inputHint && <p className="try-agent__input-hint">{inputHint}</p>}
              <div className={`try-agent__input-box${!agentId ? " try-agent__input-box--disabled" : ""}`}>
                <textarea
                  ref={textareaRef}
                  className="try-agent__textarea"
                  placeholder="Ask anything"
                  value={inputText}
                  rows={1}
                  onChange={handleTextareaChange}
                  onKeyDown={handleKeyDown}
                  disabled={!agentId}
                  aria-label="Chat input"
                />
                <div className="try-agent__input-footer">
                  <div className="try-agent__input-pills">
                    <button type="button" className="try-agent__pill" disabled>
                      {agentName || "Agent"} <LuChevronDown size={12} />
                    </button>
                    <button type="button" className="try-agent__pill" disabled>
                      Auto <LuChevronDown size={12} />
                    </button>
                  </div>
                  <div className="try-agent__input-actions">
                    <button type="button" className="try-agent__icon-btn" aria-label="Attach" disabled>
                      <LuPlus size={16} />
                    </button>
                    <button type="button" className="try-agent__icon-btn" aria-label="Voice input" disabled>
                      <LuMic size={16} />
                    </button>
                    <button
                      type="button"
                      className={`try-agent__send-btn${canSend ? " try-agent__send-btn--active" : ""}`}
                      onClick={sendMessage}
                      disabled={!canSend}
                      aria-label="Send"
                    >
                      <LuArrowUp size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default TryAgentScreen;
