/**
 * MarkdownRenderer — chat message markdown renderer with XSS protection.
 *
 * This component uses `rehype-raw` to support inline HTML in markdown, which
 * creates an XSS attack surface if the content is not sanitised first.
 * DOMPurify (via sanitizeHtml) is used to strip dangerous tags (e.g. <script>,
 * <style>) and event-handler attributes from the raw markdown string BEFORE it
 * is passed to ReactMarkdown, preventing Cross-Site Scripting in chat messages.
 */

import React, { useMemo } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

// sanitizeMarkdownContent uses DOMPurify to strip XSS vectors from chat content.
import { sanitizeMarkdownContent } from "../../chat/utils/sanitize";
import { maskSecrets } from "../../chat/utils/secretMasking";
import { useTheme } from "../../contexts/ThemeProvider";
import {
  McpVideoRenderer,
  getRenderableVideoSource,
} from "../../mcp/components/McpVideoRenderer";
import {
  getStandaloneVideoItem,
  type MarkdownNode,
} from "../../utils/markdownVideo";
import { normalizeMarkdown } from "../../utils/normalizeMarkdown";
import { splitMarkdownByMermaid } from "../../utils/mermaidMarkdown";
import MermaidDiagram from "../markdown/MermaidDiagram";
import LinkChip from "./LinkChip";

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const getChildrenText = (children: React.ReactNode): string => {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) {
    return children
      .map((child) => getChildrenText(child))
      .join("")
      .trim();
  }
  return "";
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({
  content,
  className = "",
}) => {
  const { mode } = useTheme();
  // Mask secrets first, then sanitize for XSS.
  const maskedContent = useMemo(() => maskSecrets(content ?? ""), [content]);

  if (!maskedContent || maskedContent.trim() === "") return null;

  // Sanitize before rendering: removes <script>, <style>, <iframe> and all event-handler
  // attributes that could be injected via user or bot messages.
  // sanitizeMarkdownContent (DOMPurify) preserves valid markdown HTML (headings, code,
  // tables, etc.) while stripping dangerous execution contexts.
  const safeContent = sanitizeMarkdownContent(maskedContent);
  const normalizedContent = useMemo(
    () => normalizeMarkdown(safeContent),
    [safeContent],
  );
  const markdownSegments = useMemo(
    () => splitMarkdownByMermaid(normalizedContent),
    [normalizedContent],
  );

  return (
    <div className={`markdown-content ${className}`}>
      {markdownSegments.map((segment, index) => {
        if (segment.type === "mermaid") {
          return (
            <MermaidDiagram
              key={`mermaid-${index}`}
              chart={segment.content}
              theme={mode === "dark" ? "dark" : "default"}
            />
          );
        }

        return (
          <ReactMarkdown
            key={`markdown-${index}`}
            remarkPlugins={[remarkGfm]}
            rehypePlugins={[rehypeHighlight, rehypeRaw]}
            urlTransform={(url) => {
              if (url.startsWith("chat-inline-des:")) return url;
              return defaultUrlTransform(url);
            }}
            components={{
              h1: ({ children }) => <h1 className="markdown-h1">{children}</h1>,
              h2: ({ children }) => <h2 className="markdown-h2">{children}</h2>,
              h3: ({ children }) => <h3 className="markdown-h3">{children}</h3>,

              ul: ({ children }) => <ul className="markdown-ul">{children}</ul>,
              ol: ({ children }) => <ol className="markdown-ol">{children}</ol>,
              li: ({ children, node }) => {
                const videoItem = getStandaloneVideoItem(
                  node as MarkdownNode | undefined,
                );
                if (videoItem) {
                  return <McpVideoRenderer videos={[videoItem]} />;
                }

                return <li className="markdown-li">{children}</li>;
              },

              p: ({ children, node }) => {
                const videoItem = getStandaloneVideoItem(
                  node as MarkdownNode | undefined,
                );
                if (videoItem) {
                  return <McpVideoRenderer videos={[videoItem]} />;
                }

                return <p className="markdown-p">{children}</p>;
              },

              span: ({ children, className, node: _node, ...rest }) => {
                const classes = Array.isArray(className)
                  ? className.join(" ")
                  : String(className ?? "");
                if (
                  classes.split(/\s+/).filter(Boolean).includes("markdown-des")
                ) {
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

              strong: ({ children }) => (
                <strong className="markdown-strong">{children}</strong>
              ),
              em: ({ children }) => <em className="markdown-em">{children}</em>,

              a: ({ href, children }) => {
                if (href && href.startsWith("chat-inline-des:")) {
                  const raw = href.slice("chat-inline-des:".length);
                  let text = "";
                  try {
                    // Decode base64url back to original text
                    text = decodeURIComponent(
                      escape(atob(raw.replace(/-/g, "+").replace(/_/g, "/"))),
                    );
                  } catch {
                    text = raw;
                  }
                  return <span className="markdown-des">{text}</span>;
                }

                if (href && getRenderableVideoSource(href)) {
                  const heading = getChildrenText(children);
                  return (
                    <McpVideoRenderer
                      videos={[{ url: href, heading: heading || undefined }]}
                    />
                  );
                }

                if (href && /^https?:\/\//i.test(href)) {
                  return (
                    <LinkChip
                      href={href}
                      linkText={getChildrenText(children)}
                    />
                  );
                }

                return (
                  <a
                    href={href}
                    className="markdown-a"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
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
                const isBlock =
                  typeof className === "string" &&
                  className.includes("language-");
                if (!isBlock) {
                  return (
                    <code className="markdown-code-inline">{children}</code>
                  );
                }

                return (
                  <pre className="markdown-pre">
                    <code className={className}>{children}</code>
                  </pre>
                );
              },
            }}
          >
            {segment.content}
          </ReactMarkdown>
        );
      })}
    </div>
  );
};
