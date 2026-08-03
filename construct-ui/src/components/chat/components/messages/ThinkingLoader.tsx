import React from 'react';

interface ThinkingLoaderProps {
  text?: string;
  isDocExport?: boolean;
}

/**
 * Animated thinking/loading indicator shown while the assistant is streaming.
 * `text` is a dynamic label driven by agent-activity system events.
 * `isDocExport` swaps in a document-export icon variant.
 */
export const ThinkingLoader: React.FC<ThinkingLoaderProps> = ({
  text = 'Thinking…',
  isDocExport = false,
}) => (
  <div
    className={[
      'chat-thinking-loader',
      isDocExport ? 'chat-thinking-loader--doc-export' : '',
    ].filter(Boolean).join(' ')}
    role="status"
    aria-label={text}
  >
    <span className="chat-thinking-loader__dots" aria-hidden>
      <span />
      <span />
      <span />
    </span>
    <span className="chat-thinking-loader__text">{text}</span>
  </div>
);
