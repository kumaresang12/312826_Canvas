import React, { useCallback, useRef, useState } from 'react';
import type { Key } from 'react-aria-components';
import { Chat } from '@riai/canvas-ui';
import './ChatShell.css';

import type { ChatPanelProps } from './types';
import { ChatMessageList } from './components/ChatMessageList';
import { useChatSend } from './hooks/useChatSend';
import { useChatThinking } from './hooks/useChatThinking';
import { LLMFormProvider } from './providers/LLMFormProvider';

// ─── Agent / model option shapes required by the framework ChatInput ──────────

const AGENT_OPTIONS = [
  { id: 'Agent', label: 'Agent' },
  { id: 'Ask', label: 'Ask' },
];

// ─── Inner component (must live inside LLMFormProvider) ───────────────────────

const ChatPanelContent: React.FC<ChatPanelProps> = ({
  messages,
  chatSessionId,
  projectId,
  isLoading,
  isStreaming,
  activeStreams = 0,
  initialAgent = 'Agent',
  initialModel = 'auto',
  initialBoundaryMessageId: _initialBoundaryMessageId,
  journeyActiveVersionId,
  journeyActiveVersionLabel,
  isReadOnly = false,
  isTemplateNoEdit,
  isTemplateReadOnly,
  isAgentCreationTab,
  previewEmptyState,
  onSendMessage,
  startTextStreamOnly,
  onStartUploadStream,
  clearUploadStreaming,
  onFailUploadStream,
  processSSEMessage,
  onAddFileUploadMessages,
  onAddUserMessageOnly,
  onAddAssistantMessageOnly,
  onMetadataSubmit,
  onAppendPPTArtifact,
  onCloseChat,
  renderForm,
  renderMcp,
}) => {
  // ── State ────────────────────────────────────────────────────────────────────
  const [inputText, setInputText]         = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [agentKey, setAgentKey]           = useState<Key>(initialAgent);
  const [modelKey, setModelKey]           = useState<Key>(initialModel);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [copiedMessageId, setCopiedMessageId]       = useState<string | null>(null);
  const [thumbVotes, setThumbVotes] = useState<Record<string, 'up' | 'down'>>({});

  const fileInputRef    = useRef<HTMLInputElement>(null);
  const copyTimeoutRef  = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Derived ──────────────────────────────────────────────────────────────────
  const isReadOnlyMode = isReadOnly || isTemplateNoEdit || isTemplateReadOnly;
  const isActive       = isStreaming ?? activeStreams > 0;

  // ── Hooks ────────────────────────────────────────────────────────────────────
  const { isThinking, isDocExportThinking, thinkingText } = useChatThinking({
    chatSessionId,
    activeStreams,
  });

  const { handleSend } = useChatSend({
    chatSessionId,
    onSendMessage,
    onAddFileUploadMessages,
    startTextStreamOnly,
    onStartUploadStream,
    clearUploadStreaming,
    onFailUploadStream,
    processSSEMessage,
  });

  // ── Handlers ─────────────────────────────────────────────────────────────────

  const handleSendClick = useCallback(async () => {
    if (!inputText.trim() && !selectedFiles.length) return;
    const text = inputText;
    setInputText('');
    await handleSend(text, selectedFiles, String(modelKey), String(agentKey), () =>
      setSelectedFiles([]),
    );
  }, [inputText, selectedFiles, modelKey, agentKey, handleSend]);

  const handleAttach = useCallback(() => fileInputRef.current?.click(), []);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length) setSelectedFiles((prev) => [...prev, ...files]);
    e.target.value = '';
  }, []);

  const handleRemoveFile = useCallback(
    (index: number) => setSelectedFiles((prev) => prev.filter((_, i) => i !== index)),
    [],
  );

  const handleCopy = useCallback((messageId: string) => {
    const msg = messages.find((m) => m.id === messageId);
    if (msg?.content) navigator.clipboard.writeText(msg.content).catch(() => {});
    setCopiedMessageId(messageId);
    if (copyTimeoutRef.current) clearTimeout(copyTimeoutRef.current);
    copyTimeoutRef.current = setTimeout(() => setCopiedMessageId(null), 3000);
  }, [messages]);

  const handleThumbVote = useCallback(
    (messageId: string, vote: 'up' | 'down') =>
      setThumbVotes((prev) => {
        if (prev[messageId] === vote) {
          const next = { ...prev };
          delete next[messageId];
          return next;
        }
        return { ...prev, [messageId]: vote };
      }),
    [],
  );

  // ── Render-slot base props passed down to ChatMessageList ─────────────────────
  const mcpSlotBase = {
    chatSessionId, projectId, onAppendPPTArtifact,
    onAddUserMessageOnly, onAddAssistantMessageOnly,
    onConfirmSubmit: startTextStreamOnly
      ? (responseText: string) => startTextStreamOnly(responseText)
      : undefined,
  };

  const formSlotBase = {
    chatSessionId, projectId, onAppendPPTArtifact,
    onAddUserMessageOnly,
    onFormSubmit: startTextStreamOnly
      ? (responseText: string) => startTextStreamOnly(responseText)
      : undefined,
  };

  // ── Model options fed to the framework ChatInput ───────────────────────────
  // Pass a single option with the current value so the dropdown always has a
  // selection. Consumers that want a real model picker can enhance later.
  const modelOptions = [{ id: String(modelKey), label: String(modelKey) }];

  const chatTitle = showVersionHistory
    ? 'Version History'
    : journeyActiveVersionLabel ?? 'Chat';

  return (
    <>
      {/* Hidden file input — triggered by the framework ChatInput's onAttach */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        aria-hidden
        onChange={handleFileChange}
      />

      <Chat
        title={chatTitle}
        inputValue={inputText}
        onInputChange={setInputText}
        agentOptions={AGENT_OPTIONS}
        agentValue={agentKey}
        onAgentChange={setAgentKey}
        modelOptions={modelOptions}
        modelValue={modelKey}
        onModelChange={setModelKey}
        onAttach={handleAttach}
        onSend={isActive ? undefined : handleSendClick}
        onHistoryClick={() => setShowVersionHistory((v) => !v)}
        onExpandClick={onCloseChat}
        scrollTrigger={messages.length}
        hideInput={isReadOnlyMode || isLoading}
      >
        {/* RIAI-specific message rendering passed as children to the framework Chat */}
        <ChatMessageList
          messages={messages}
          isThinking={isThinking}
          thinkingText={thinkingText}
          isDocExportThinking={isDocExportThinking}
          showVersionHistory={showVersionHistory}
          isVersionView={Boolean(journeyActiveVersionId)}
          isAgentCreationTab={isAgentCreationTab}
          previewEmptyState={previewEmptyState}
          copiedMessageId={copiedMessageId}
          thumbVoteByMessageId={thumbVotes}
          onCopy={handleCopy}
          onThumbVote={handleThumbVote}
          renderForm={renderForm}
          renderMcp={renderMcp}
          mcpSlotBase={mcpSlotBase}
          formSlotBase={formSlotBase}
          stagedFiles={selectedFiles}
          onRemoveStagedFile={handleRemoveFile}
        />
      </Chat>
    </>
  );
};

// ─── Public export — LLMFormProvider wraps the inner component ────────────────

/**
 * ChatPanel — RIAI chat UI built on the framework's `Chat` component.
 *
 * Architecture:
 * ```
 * ChatPanel
 * └── LLMFormProvider
 *     └── framework Chat  (header + scroll container + ChatInput)
 *         └── ChatMessageList (children slot)
 *             ├── AssistantMessage  → MarkdownRenderer / ThinkingThread / renderForm slot
 *             ├── UserMessage
 *             ├── ArtifactMessage
 *             ├── McpMessage        → renderMcp slot
 *             └── ThinkingLoader
 * ```
 *
 * Render slots:
 * - `renderForm(props)` — inject DynamicFormRenderer / LLM form engine
 * - `renderMcp(message, props)` — inject McpRenderer
 */
export const ChatPanel: React.FC<ChatPanelProps> = (props) => (
  <LLMFormProvider>
    <ChatPanelContent {...props} />
  </LLMFormProvider>
);
