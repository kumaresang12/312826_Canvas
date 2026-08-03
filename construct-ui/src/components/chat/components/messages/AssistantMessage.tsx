import React, { useMemo } from 'react';
import './AssistantMessage.css';
import { Button, ThumbsUpFilledIcon, ThumbsDownFilledIcon } from '@riai/canvas-ui';
import { Copy06, ThumbsUp, ThumbsDown, Check } from '@untitledui/icons';

import type { ChatMessage } from '../../chatTypes';
import type { FormRenderSlotProps } from '../../types';
import { LinkCard } from '../renderers/LinkCard';
import { MarkdownRenderer } from '../renderers/MarkdownRenderer';
import { StepsRenderer } from '../renderers/StepsRenderer';
import { ThinkingThread } from '../renderers/ThinkingThread';
import type { ReasoningEntry } from '../renderers/ThinkingThread';

interface AssistantMessageProps {
  message: ChatMessage;
  /** Whether to show the reaction bar (copy, thumbs). */
  showReactions?: boolean;
  /** Fired when the user copies message text. */
  onCopy?: (messageId: string) => void;
  /** Fired on thumbs up/down. */
  onThumbVote?: (messageId: string, vote: 'up' | 'down') => void;
  /** Current vote for this message (from local state). */
  thumbVote?: 'up' | 'down' | undefined;
  /** Whether this message's copy was just triggered (shows check icon). */
  isCopied?: boolean;
  /** Render slot for LLM form metadata. */
  renderForm?: (props: FormRenderSlotProps) => React.ReactNode;
  /** Base props forwarded to the form slot. */
  formSlotBase?: Omit<FormRenderSlotProps, 'formId' | 'messageId'>;
  /** Whether message is in a version-view (read-only snapshot). */
  isVersionView?: boolean;
}

/**
 * Renders an assistant message supporting three content architectures:
 *
 * A. **Parts-based** (`message.parts[]`) — new streaming architecture.
 *    Renders text, link, and metadata parts in order with inline form blocks.
 *
 * B. **Structured steps** (`message.structuredData.steps`) — step-card list.
 *
 * C. **Legacy** (`message.content`) — plain markdown fallback.
 *
 * ThinkingThread is rendered above the content when `reasoningThread` is present.
 * Reaction bar (copy, thumbs) is rendered below.
 */
export const AssistantMessage: React.FC<AssistantMessageProps> = ({
  message,
  showReactions = true,
  onCopy,
  onThumbVote,
  thumbVote,
  isCopied,
  renderForm,
  formSlotBase,
  isVersionView,
}) => {
  const reasoningEntries = useMemo<ReasoningEntry[]>(
    () =>
      (message.reasoningThread ?? []).map((e) => ({
        id: e.id,
        subject: e.subject,
        content: e.content,
        kind: e.kind,
        mode: e.mode,
        model: e.model,
        links: e.links,
        eventSource: e.eventSource,
      })),
    [message.reasoningThread],
  );

  const renderContent = () => {
    // ── Path A: parts-based ─────────────────────────────────────────────────
    if (message.parts && message.parts.length > 0) {
      return message.parts.map((part, i) => {
        if (part.type === 'text') {
          return (
            <MarkdownRenderer
              key={i}
              content={part.value}
              className="chat-message__markdown"
            />
          );
        }
        if (part.type === 'link') {
          return <LinkCard key={i} links={part.value} />;
        }
        if (part.type === 'metadata' && renderForm) {
          const formId = part.value.instanceId ?? `form-${i}`;
          return renderForm({
            ...formSlotBase,
            formId,
            messageId: message.id,
            isSubmitted: message.metadataSubmitted,
          });
        }
        return null;
      });
    }

    // ── Path B: structured steps ────────────────────────────────────────────
    if (message.structuredData?.steps && message.structuredData.steps.length > 0) {
      return <StepsRenderer steps={message.structuredData.steps} />;
    }

    // ── Path C: legacy markdown ──────────────────────────────────────────────
    return (
      <MarkdownRenderer
        content={message.content}
        className="chat-message__markdown"
      />
    );
  };

  return (
    <div
      className={[
        'chat-message',
        'chat-message--assistant',
        message.isStreaming ? 'chat-message--streaming' : '',
      ].filter(Boolean).join(' ')}
    >
      {/* Thinking thread above message content */}
      {reasoningEntries.length > 0 && (
        <ThinkingThread entries={reasoningEntries} />
      )}

      {/* Message body */}
      <div className="chat-message__body">
        {renderContent()}
      </div>

      {/* Reaction bar — hidden while streaming, in version view, or when not shown */}
      {showReactions && !message.isStreaming && !isVersionView && (
        <div className="chat-message__reactions">
          <Button
            color="tertiary"
            size="xs"
            iconLeading={isCopied ? Check : Copy06}
            aria-label="Copy message"
            onPress={() => onCopy?.(message.id)}
            className={[
              'chat-message__reaction-btn',
              isCopied ? 'chat-message__reaction-btn--active' : '',
            ].filter(Boolean).join(' ')}
          />
          <Button
            color="tertiary"
            size="xs"
            iconLeading={thumbVote === 'up' ? ThumbsUpFilledIcon : ThumbsUp}
            aria-label={thumbVote === 'up' ? 'Remove thumbs up' : 'Thumbs up'}
            title={thumbVote === 'up' ? 'Remove thumbs up' : 'Thumbs up'}
            onPress={() => onThumbVote?.(message.id, 'up')}
            className={[
              'chat-message__reaction-btn',
              thumbVote === 'up' ? 'chat-message__reaction-btn--active' : '',
            ].filter(Boolean).join(' ')}
          />
          <Button
            color="tertiary"
            size="xs"
            iconLeading={thumbVote === 'down' ? ThumbsDownFilledIcon : ThumbsDown}
            aria-label={thumbVote === 'down' ? 'Remove thumbs down' : 'Thumbs down'}
            title={thumbVote === 'down' ? 'Remove thumbs down' : 'Thumbs down'}
            onPress={() => onThumbVote?.(message.id, 'down')}
            className={[
              'chat-message__reaction-btn',
              thumbVote === 'down' ? 'chat-message__reaction-btn--active' : '',
            ].filter(Boolean).join(' ')}
          />
        </div>
      )}
    </div>
  );
};
