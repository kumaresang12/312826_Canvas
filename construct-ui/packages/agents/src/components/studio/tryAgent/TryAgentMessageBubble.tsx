import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { TryAgentChatMessage } from './types';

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

export const TryAgentMessageBubble: React.FC<{ message: TryAgentChatMessage }> = ({
  message,
}) => {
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
