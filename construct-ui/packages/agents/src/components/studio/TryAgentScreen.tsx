import React, { useCallback, useEffect, useRef, useState } from 'react';
import { streamAgentChat } from '../../api/agentChat';
import { TryAgentChatPane } from './tryAgent/TryAgentChatPane';
import { TryAgentComposer } from './tryAgent/TryAgentComposer';
import { TryAgentHeader } from './tryAgent/TryAgentHeader';
import type { TryAgentActiveTab, TryAgentChatMessage } from './tryAgent/types';
import { TRY_AGENT_GREETING } from './tryAgent/types';

export type TryAgentScreenProps = {
  agentName: string;
  agentId: string;
  deployUrl?: string | null;
  published?: boolean;
  onBack: () => void;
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
  const [activeTab, setActiveTab] = useState<TryAgentActiveTab>('chat');
  const [messages, setMessages] = useState<TryAgentChatMessage[]>([
    { id: 'greeting', role: 'assistant', content: TRY_AGENT_GREETING },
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
      <TryAgentHeader
        agentName={agentName}
        agentLetter={agentLetter}
        published={published}
        deployUrl={deployUrl}
        activeTab={activeTab}
        onBack={onBack}
        onTabChange={setActiveTab}
      />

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
            <TryAgentChatPane messages={messages} bottomRef={bottomRef} />
            <TryAgentComposer
              inputText={inputText}
              agentId={agentId}
              isStreaming={isStreaming}
              canSend={canSend}
              textareaRef={textareaRef}
              onTextareaChange={onTextareaChange}
              onKeyDown={onKeyDown}
              onSend={sendMessage}
            />
          </>
        )}
      </div>
    </div>
  );
};
