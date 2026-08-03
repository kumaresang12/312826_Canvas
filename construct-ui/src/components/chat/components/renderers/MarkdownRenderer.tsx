import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

/**
 * Renders assistant message markdown.
 * Uses react-markdown + remark-gfm for tables, strikethrough, task lists.
 * Custom link renderer opens in a new tab safely.
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className }) => {
  const safeContent = useMemo(() => content ?? '', [content]);

  return (
    <div className={['chat-markdown', className].filter(Boolean).join(' ')}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="chat-markdown__link"
              {...props}
            >
              {children}
            </a>
          ),
          code: ({ className: codeClass, children, ...props }) => {
            const isBlock = codeClass?.startsWith('language-');
            return isBlock ? (
              <pre className="chat-markdown__pre">
                <code className={['chat-markdown__code-block', codeClass].filter(Boolean).join(' ')} {...props}>
                  {children}
                </code>
              </pre>
            ) : (
              <code className="chat-markdown__code-inline" {...props}>
                {children}
              </code>
            );
          },
          table: ({ children, ...props }) => (
            <div className="chat-markdown__table-wrapper">
              <table className="chat-markdown__table" {...props}>{children}</table>
            </div>
          ),
          ul: ({ children, ...props }) => (
            <ul className="chat-markdown__ul" {...props}>{children}</ul>
          ),
          ol: ({ children, ...props }) => (
            <ol className="chat-markdown__ol" {...props}>{children}</ol>
          ),
          h1: ({ children, ...props }) => <h1 className="chat-markdown__h1" {...props}>{children}</h1>,
          h2: ({ children, ...props }) => <h2 className="chat-markdown__h2" {...props}>{children}</h2>,
          h3: ({ children, ...props }) => <h3 className="chat-markdown__h3" {...props}>{children}</h3>,
        }}
      >
        {safeContent}
      </ReactMarkdown>
    </div>
  );
};
