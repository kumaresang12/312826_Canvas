import React from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import rehypeRaw from 'rehype-raw';
import remarkGfm from 'remark-gfm';

import { normalizeMarkdown } from '../../utils/normalizeMarkdown';
import { sanitizeUserContent } from '../../utils/sanitizeUserContent';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  if (!content || content.trim() === '') return null;

  const sanitizedContent = sanitizeUserContent(content);
  if (!sanitizedContent || sanitizedContent.trim() === '') return null;

  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight, rehypeRaw]}
        urlTransform={(url) => {
          if (url.startsWith('chat-inline-des:')) return url;
          return defaultUrlTransform(url);
        }}
        components={{
          h1: ({ children }) => <h1 className="markdown-h1">{children}</h1>,
          h2: ({ children }) => <h2 className="markdown-h2">{children}</h2>,
          h3: ({ children }) => <h3 className="markdown-h3">{children}</h3>,

          ul: ({ children }) => <ul className="markdown-ul">{children}</ul>,
          ol: ({ children }) => <ol className="markdown-ol">{children}</ol>,
          li: ({ children }) => <li className="markdown-li">{children}</li>,

          p: ({ children }) => <p className="markdown-p">{children}</p>,

          span: ({ children, className, node: _node, ...rest }) => {
            const classes = Array.isArray(className)
              ? className.join(' ')
              : String(className ?? '');
            if (classes.split(/\s+/).filter(Boolean).includes('markdown-des')) {
              return (
                <span className="markdown-des" {...rest}>
                  {children}
                </span>
              );
            }
            return (
              <span className={className} {...rest}>
                {children}
              </span>
            );
          },

          strong: ({ children }) => <strong className="markdown-strong">{children}</strong>,
          em: ({ children }) => <em className="markdown-em">{children}</em>,

          a: ({ href, children }) => {
            if (href && href.startsWith('chat-inline-des:')) {
              const raw = href.slice('chat-inline-des:'.length);
              let text = '';
              try {
                // Decode base64url back to original text
                text = decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/'))));
              } catch {
                text = raw;
              }
              return <span className="markdown-des">{text}</span>;
            }
            return (
              <a href={href} className="markdown-a" target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },

          table: ({ children }) => (
            <div className="markdown-table-wrapper">
              <table className="markdown-table">{children}</table>
            </div>
          ),

          code({ className, children }) {
            const isBlock = typeof className === 'string' && className.includes('language-');
            if (!isBlock) {
              return <code className="markdown-code-inline">{children}</code>;
            }

            return (
              <pre className="markdown-pre">
                <code className={className}>{children}</code>
              </pre>
            );
          },
        }}
      >
        {normalizeMarkdown(sanitizedContent)}
      </ReactMarkdown>
    </div>
  );
};
