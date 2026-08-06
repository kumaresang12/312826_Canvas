import React from 'react';
import { TryAgentMessageBubble } from './TryAgentMessageBubble';
import type { TryAgentChatMessage } from './types';

export type TryAgentChatPaneProps = {
  messages: TryAgentChatMessage[];
  bottomRef: React.RefObject<HTMLDivElement | null>;
};

export const TryAgentChatPane: React.FC<TryAgentChatPaneProps> = ({ messages, bottomRef }) => (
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
        <TryAgentMessageBubble key={msg.id} message={msg} />
      ),
    )}
    <div ref={bottomRef} />
  </div>
);
