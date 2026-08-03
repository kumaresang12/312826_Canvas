import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@riai/canvas-ui';
import { streamAgentChat } from '../../api/agentChat';
import { ArrowLeftIcon, ArrowUpIcon } from './StudioIcons';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
};

export type TryAgentScreenProps = {
  agentName: string;
  agentId: string;
  deployUrl?: string | null;
  published?: boolean;
  onBack: () => void;
};

type ActiveTab = 'chat' | 'eval';

const GREETING =
  "Hi — I'm your agent. I can help you with your task. What would you like to start with?";

const tabStyle = (active: boolean): React.CSSProperties => ({
  margin: 0,
  padding: '6px 12px',
  border: 'none',
  borderBottom: active
    ? '2px solid var(--color-fg-brand-primary, #46afb8)'
    : '2px solid transparent',
  background: 'transparent',
  color: active
    ? 'var(--color-text-primary, #1e293b)'
    : 'var(--color-text-secondary, #64748b)',
  font: 'inherit',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});

const markdownRootStyle: React.CSSProperties = {
  fontSize: 14,
  lineHeight: 1.5,
  wordBreak: 'break-word',
};

/** Minimal markdown element styles — design tokens, no Tailwind. */
const mdComponents = {
  p: ({ children }: { children?: React.ReactNode }) => (
    <p style={{ margin: '0 0 0.5em' }}>{children}</p>
  ),
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul style={{ margin: '0 0 0.5em', paddingLeft: '1.25em' }}>{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol style={{ margin: '0 0 0.5em', paddingLeft: '1.25em' }}>{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => (
    <li style={{ marginBottom: 2 }}>{children}</li>
  ),
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong style={{ fontWeight: 700 }}>{children}</strong>
  ),
  em: ({ children }: { children?: React.ReactNode }) => <em>{children}</em>,
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      style={{ color: 'var(--color-fg-brand-primary, #46afb8)' }}
    >
      {children}
    </a>
  ),
  code: ({ children, className }: { children?: React.ReactNode; className?: string }) => {
    const block = Boolean(className);
    if (block) {
      return (
        <code
          className={className}
          style={{
            display: 'block',
            margin: '0.5em 0',
            padding: '8px 10px',
            borderRadius: 8,
            background: 'var(--color-bg-tertiary, #f1f5f9)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 12,
            whiteSpace: 'pre-wrap',
            overflowX: 'auto',
          }}
        >
          {children}
        </code>
      );
    }
    return (
      <code
        style={{
          padding: '1px 4px',
          borderRadius: 4,
          background: 'var(--color-bg-tertiary, #f1f5f9)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '0.92em',
        }}
      >
        {children}
      </code>
    );
  },
  pre: ({ children }: { children?: React.ReactNode }) => (
    <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{children}</pre>
  ),
};

const ChatBubble: React.FC<{ message: ChatMessage }> = ({ message }) => {
  if (message.role === 'user') {
    return (
      <div
        data-testid="try-agent-bubble-user"
        style={{
          alignSelf: 'flex-end',
          maxWidth: '75%',
          padding: '10px 14px',
          borderRadius: 12,
          background: 'var(--color-bg-brand-solid, #46afb8)',
          color: 'var(--color-fg-white, #fff)',
          fontSize: 14,
          lineHeight: 1.45,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {message.content}
      </div>
    );
  }

  return (
    <div
      data-testid="try-agent-bubble-assistant"
      style={{
        alignSelf: 'flex-start',
        maxWidth: '85%',
        padding: '10px 14px',
        borderRadius: 12,
        background: 'var(--color-bg-secondary, #f8fafc)',
        color: 'var(--color-text-primary, #1e293b)',
      }}
    >
      <div style={markdownRootStyle}>
        {message.content ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
            {message.content}
          </ReactMarkdown>
        ) : message.isStreaming ? (
          '…'
        ) : null}
        {message.isStreaming ? (
          <span aria-hidden style={{ opacity: 0.5 }}>
            ▍
          </span>
        ) : null}
      </div>
    </div>
  );
};

/**
 * Live Test screen — chat against POST /v1/agents/{id}/chat (web TryAgentScreen parity).
 */
export const TryAgentScreen: React.FC<TryAgentScreenProps> = ({
  agentName,
  agentId,
  deployUrl,
  published = false,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'assistant', content: GREETING },
  ]);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const sessionId = useRef(crypto.randomUUID());
  const a2aContextId = useRef<string | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const agentLetter = (agentName || 'A').charAt(0).toUpperCase();
  const canSend = inputText.trim().length > 0 && !isStreaming && Boolean(agentId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const sendMessage = useCallback(() => {
    if (!canSend || !agentId) return;

    const userText = inputText.trim();
    const assistantId = crypto.randomUUID();

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', content: userText },
      { id: assistantId, role: 'assistant', content: '', isStreaming: true },
    ]);
    setInputText('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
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
        onA2AContext: (ctxId) => {
          a2aContextId.current = ctxId;
        },
      },
    );

    abortRef.current = controller;
  }, [agentId, canSend, inputText]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const onTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
  };

  return (
    <div
      data-testid="studio-try-agent"
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        width: '100%',
        background: 'var(--color-bg-primary, #ffffff)',
      }}
    >
      <div style={{ padding: '12px 20px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          leadingIcon={ArrowLeftIcon}
          onPress={onBack}
        >
          Back to builder
        </Button>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              aria-hidden
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background: 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.15))',
                color: 'var(--color-fg-brand-primary, #46afb8)',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {agentLetter}
            </div>
            <div>
              <h2
                style={{
                  margin: 0,
                  fontSize: 18,
                  fontWeight: 700,
                  color: 'var(--color-text-primary, #1e293b)',
                }}
              >
                Try this agent
              </h2>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: 12,
                  color: 'var(--color-text-tertiary, #94a3b8)',
                }}
              >
                {agentName || 'Agent'}
                {published ? ' · Published' : ' · Ready to test'}
                {deployUrl ? ` · ${deployUrl}` : ''}
              </p>
            </div>
          </div>

          <div role="tablist" aria-label="Test views" style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chat'}
              data-testid="try-agent-tab-chat"
              style={tabStyle(activeTab === 'chat')}
              onClick={() => setActiveTab('chat')}
            >
              Chat
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'eval'}
              data-testid="try-agent-tab-eval"
              style={tabStyle(activeTab === 'eval')}
              onClick={() => setActiveTab('eval')}
            >
              Eval suite
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          padding: '16px 20px 20px',
        }}
      >
        {activeTab === 'eval' ? (
          <div
            data-testid="try-agent-eval-placeholder"
            style={{
              flex: 1,
              display: 'grid',
              placeItems: 'center',
              color: 'var(--color-text-secondary, #64748b)',
              fontSize: 14,
            }}
          >
            <p style={{ margin: 0 }}>Eval suite is coming soon.</p>
          </div>
        ) : (
          <>
            <div
              role="log"
              aria-live="polite"
              data-testid="try-agent-messages"
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                paddingBottom: 16,
              }}
            >
              {messages.map((msg) =>
                msg.id === 'greeting' ? (
                  <p
                    key={msg.id}
                    data-testid="try-agent-greeting"
                    style={{
                      margin: '8px auto 4px',
                      maxWidth: 480,
                      textAlign: 'center',
                      fontSize: 15,
                      lineHeight: 1.5,
                      color: 'var(--color-text-secondary, #64748b)',
                    }}
                  >
                    {msg.content}
                  </p>
                ) : (
                  <ChatBubble key={msg.id} message={msg} />
                ),
              )}
              <div ref={bottomRef} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  padding: 12,
                  borderRadius: 12,
                  border: '1px solid var(--color-border-secondary, #e5e7eb)',
                  background: 'var(--color-bg-primary, #ffffff)',
                }}
              >
                <textarea
                  ref={textareaRef}
                  data-testid="try-agent-input"
                  aria-label="Chat input"
                  placeholder="Ask anything"
                  value={inputText}
                  rows={1}
                  disabled={!agentId || isStreaming}
                  onChange={onTextareaChange}
                  onKeyDown={onKeyDown}
                  style={{
                    width: '100%',
                    resize: 'none',
                    border: 'none',
                    outline: 'none',
                    font: 'inherit',
                    fontSize: 14,
                    lineHeight: 1.45,
                    color: 'var(--color-text-primary, #1e293b)',
                    background: 'transparent',
                    maxHeight: 160,
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    leadingIcon={ArrowUpIcon}
                    isDisabled={!canSend}
                    onPress={sendMessage}
                    aria-label="Send"
                  >
                    Send
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
