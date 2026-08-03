import React from 'react';
import { Button } from '@riai/canvas-ui';
import { XClose } from '@untitledui/icons';

import type { ChatMessage } from '../chatTypes';
import type { FormRenderSlotProps, McpRenderSlotProps } from '../types';
import { ArtifactMessage } from './messages/ArtifactMessage';
import { AssistantMessage } from './messages/AssistantMessage';
import { McpMessage } from './messages/McpMessage';
import { ThinkingLoader } from './messages/ThinkingLoader';
import { UserMessage } from './messages/UserMessage';

interface ChatMessageListProps {
  messages: ChatMessage[];
  isThinking: boolean;
  thinkingText: string;
  isDocExportThinking: boolean;
  showVersionHistory: boolean;
  isVersionView?: boolean;
  isAgentCreationTab?: boolean;
  previewEmptyState?: React.ReactNode;
  // Reaction state
  copiedMessageId?: string | null;
  thumbVoteByMessageId?: Record<string, 'up' | 'down'>;
  onCopy?: (messageId: string) => void;
  onThumbVote?: (messageId: string, vote: 'up' | 'down') => void;
  // Render slots
  renderForm?: (props: FormRenderSlotProps) => React.ReactNode;
  renderMcp?: (message: ChatMessage, props: McpRenderSlotProps) => React.ReactNode;
  mcpSlotBase?: McpRenderSlotProps;
  formSlotBase?: Omit<FormRenderSlotProps, 'formId' | 'messageId'>;
  // Version history slot
  versionHistorySlot?: React.ReactNode;
  // Staged files shown at the bottom of the message area before send
  stagedFiles?: File[];
  onRemoveStagedFile?: (index: number) => void;
}

/**
 * RIAI message list — rendered as `children` inside the framework's `Chat` component.
 *
 * The framework `Chat` owns the scroll container and scroll-to-bottom anchor,
 * so this component does NOT manage scroll refs or logic.
 *
 * Render order per message:
 *   MCP_UI  → McpMessage
 *   artifact → ArtifactMessage
 *   user     → UserMessage
 *   assistant → AssistantMessage (parts / steps / legacy paths)
 *
 * MCP reactions-deferral: an assistant bubble immediately followed by one or
 * more MCP_UI messages defers its reaction bar past the last MCP_UI in that run.
 */
export const ChatMessageList: React.FC<ChatMessageListProps> = ({
  messages,
  isThinking,
  thinkingText,
  isDocExportThinking,
  showVersionHistory,
  isVersionView,
  isAgentCreationTab,
  previewEmptyState,
  copiedMessageId,
  thumbVoteByMessageId,
  onCopy,
  onThumbVote,
  renderForm,
  renderMcp,
  mcpSlotBase,
  formSlotBase,
  versionHistorySlot,
  stagedFiles = [],
  onRemoveStagedFile,
}) => {
  const deferredReactionIds = React.useMemo(() => {
    const deferred = new Set<string>();
    for (let i = 0; i < messages.length - 1; i++) {
      if (messages[i].role === 'assistant' && messages[i].type !== 'MCP_UI') {
        let j = i + 1;
        while (j < messages.length && messages[j].type === 'MCP_UI') j++;
        if (j > i + 1) deferred.add(messages[i].id);
      }
    }
    return deferred;
  }, [messages]);

  return (
    <>
      {showVersionHistory && versionHistorySlot}

      {!showVersionHistory && messages.length === 0 && (
        previewEmptyState ?? (
          isAgentCreationTab ? (
            <div className="chat-message-list__empty chat-message-list__empty--agent">
              <p>Configure your agent and start a conversation.</p>
            </div>
          ) : (
            <div className="chat-message-list__empty">
              <p>Send a message to get started.</p>
            </div>
          )
        )
      )}

      {!showVersionHistory &&
        messages.map((message) => {
          if (message.type === 'MCP_UI') {
            return (
              <McpMessage
                key={message.id}
                message={message}
                renderMcp={renderMcp}
                slotProps={mcpSlotBase ?? {}}
              />
            );
          }

          if (message.type === 'artifact') {
            return <ArtifactMessage key={message.id} message={message} />;
          }

          if (message.role === 'user') {
            return <UserMessage key={message.id} message={message} />;
          }

          if (message.role === 'assistant') {
            return (
              <AssistantMessage
                key={message.id}
                message={message}
                showReactions={!deferredReactionIds.has(message.id)}
                isCopied={copiedMessageId === message.id}
                thumbVote={thumbVoteByMessageId?.[message.id]}
                onCopy={onCopy}
                onThumbVote={onThumbVote}
                renderForm={renderForm}
                formSlotBase={formSlotBase}
                isVersionView={isVersionView}
              />
            );
          }

          return null;
        })}

      {isThinking && (
        <ThinkingLoader text={thinkingText} isDocExport={isDocExportThinking} />
      )}

      {stagedFiles.length > 0 && (
        <div className="chat-staged-files">
          {stagedFiles.map((file, i) => (
            <div key={i} className="chat-staged-file">
              <span className="chat-staged-file__name">{file.name}</span>
              {onRemoveStagedFile && (
                <Button
                  color="tertiary"
                  size="xs"
                  iconLeading={XClose}
                  aria-label={`Remove ${file.name}`}
                  onPress={() => onRemoveStagedFile(i)}
                  className="chat-staged-file__remove"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
};
