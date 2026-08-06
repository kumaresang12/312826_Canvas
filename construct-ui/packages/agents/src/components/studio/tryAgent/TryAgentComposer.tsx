import React from 'react';
import { Button } from '@riai/canvas-ui';
import { ArrowUpIcon } from '../StudioIcons';

export type TryAgentComposerProps = {
  inputText: string;
  agentId: string;
  isStreaming: boolean;
  canSend: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onTextareaChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
};

export const TryAgentComposer: React.FC<TryAgentComposerProps> = ({
  inputText,
  agentId,
  isStreaming,
  canSend,
  textareaRef,
  onTextareaChange,
  onKeyDown,
  onSend,
}) => (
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
          color="primary"
          size="sm"
          iconLeading={ArrowUpIcon}
          isDisabled={!canSend}
          onPress={onSend}
          aria-label="Send"
        >
          Send
        </Button>
      </div>
    </div>
  </div>
);
