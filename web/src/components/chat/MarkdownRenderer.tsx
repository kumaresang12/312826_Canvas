import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownRendererProps {
    content: string;
    className?: string;
}

/**
 * Markdown Renderer Component
 *
 * Pure renderer - no preprocessing, no text modification, no formatting logic.
 * Simply passes content to ReactMarkdown and lets it handle rendering.
 *
 * CRITICAL: This component does NOT:
 * - Fix bold syntax
 * - Repair markdown
 * - Normalize text
 * - Restructure lists
 * - Insert line breaks
 * - Touch metadata
 * - Clean or modify content in any way
 *
 * If markdown is broken, it will render as-is (which is correct behavior).
 * Only the backend or stream assembler should fix incomplete markdown.
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
    if (!content || content.trim() === '') {
        return null;
    }

    return (
        <div className={`markdown-content ${className}`}>
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                skipHtml
                components={{
                    h1: ({ children }) => <h1 className="markdown-h1">{children}</h1>,
                    h2: ({ children }) => <h2 className="markdown-h2">{children}</h2>,
                    h3: ({ children }) => <h3 className="markdown-h3">{children}</h3>,
                    ul: ({ children }) => <ul className="markdown-ul">{children}</ul>,
                    ol: ({ children }) => <ol className="markdown-ol">{children}</ol>,
                    li: ({ children }) => <li className="markdown-li">{children}</li>,
                    p: ({ children }) => <p className="markdown-p">{children}</p>,
                    strong: ({ children }) => <strong className="markdown-strong">{children}</strong>,
                    em: ({ children }) => <em className="markdown-em">{children}</em>,
                    a: ({ href, children }) => (
                        <a href={href} className="markdown-a" target="_blank" rel="noopener noreferrer">
                            {children}
                        </a>
                    ),
                }}
            >
                {content}
            </ReactMarkdown>
        </div>
    );
};