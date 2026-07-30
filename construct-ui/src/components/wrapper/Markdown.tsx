import type { FC } from 'react';
import type { Components } from 'react-markdown';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { asRecord, asString, type StreamFrame } from './streamFrame';
import './Markdown.css';

type ImgAttrs = {
  src: string;
  alt: string;
  className?: string;
  width?: number | string;
  height?: number | string;
};

const IMG_TAG_RE = /<img\b([^>]*)\/?>/gi;

function readAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const m = attrs.match(re);
  return m?.[1] ?? m?.[2] ?? m?.[3];
}

/** Turn streamed `<img …>` HTML into markdown images so GFM can render them. */
export function normalizeMarkdownHtml(markdown: string): string {
  return markdown.replace(IMG_TAG_RE, (_full, attrs: string) => {
    const src = readAttr(attrs, 'src');
    if (!src) return '';
    const alt = readAttr(attrs, 'alt') ?? '';
    const cls = readAttr(attrs, 'class') ?? readAttr(attrs, 'className') ?? '';
    // Encode class/size in the title slot: ![alt](src "class=…;w=…;h=…")
    const meta = [
      cls ? `class=${cls}` : '',
      readAttr(attrs, 'width') ? `w=${readAttr(attrs, 'width')}` : '',
      readAttr(attrs, 'height') ? `h=${readAttr(attrs, 'height')}` : '',
    ]
      .filter(Boolean)
      .join(';');
    const titlePart = meta ? ` "${meta}"` : '';
    return `![${alt}](${src}${titlePart})`;
  });
}

function parseImgTitle(title: string | undefined): Omit<ImgAttrs, 'src' | 'alt'> {
  if (!title) return {};
  const out: Omit<ImgAttrs, 'src' | 'alt'> = {};
  for (const part of title.split(';')) {
    const [k, ...rest] = part.split('=');
    const v = rest.join('=');
    if (k === 'class' && v) out.className = v;
    if (k === 'w' && v) out.width = v;
    if (k === 'h' && v) out.height = v;
  }
  return out;
}

const components: Components = {
  h1: ({ children }) => <h1 className="markdown-h1 ask-ai-md__h1">{children}</h1>,
  h2: ({ children }) => <h2 className="markdown-h2 ask-ai-md__h2">{children}</h2>,
  h3: ({ children }) => <h3 className="markdown-h3 ask-ai-md__h3">{children}</h3>,
  h4: ({ children }) => <h4 className="markdown-h4 ask-ai-md__h4">{children}</h4>,
  p: ({ children }) => <p className="markdown-p ask-ai-md__p">{children}</p>,
  ul: ({ children }) => <ul className="markdown-ul ask-ai-md__ul">{children}</ul>,
  ol: ({ children }) => <ol className="markdown-ol ask-ai-md__ol">{children}</ol>,
  li: ({ children }) => <li className="markdown-li ask-ai-md__li">{children}</li>,
  strong: ({ children }) => (
    <strong className="markdown-strong ask-ai-md__strong">{children}</strong>
  ),
  em: ({ children }) => <em className="markdown-em ask-ai-md__em">{children}</em>,
  a: ({ href, children }) => (
    <a
      className="markdown-a ask-ai-md__a"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  ),
  img: ({ src, alt, title }) => {
    const meta = parseImgTitle(title);
    return (
      <img
        src={src}
        alt={alt ?? ''}
        className={meta.className}
        width={meta.width}
        height={meta.height}
        loading="lazy"
      />
    );
  },
  code: ({ className, children, ...props }) => {
    const isBlock = Boolean(className?.includes('language-'));
    if (isBlock) {
      return (
        <code className={`ask-ai-md__code-block ${className ?? ''}`} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code className="markdown-code-inline ask-ai-md__code" {...props}>
        {children}
      </code>
    );
  },
  pre: ({ children }) => <pre className="markdown-pre ask-ai-md__pre">{children}</pre>,
  blockquote: ({ children }) => (
    <blockquote className="markdown-blockquote ask-ai-md__blockquote">{children}</blockquote>
  ),
  table: ({ children }) => (
    <div className="markdown-table-wrapper ask-ai-md__table-wrap">
      <table className="markdown-table ask-ai-md__table">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead>{children}</thead>,
  th: ({ children }) => <th className="ask-ai-md__th">{children}</th>,
  td: ({ children }) => <td className="ask-ai-md__td">{children}</td>,
  hr: () => <hr className="markdown-divider ask-ai-md__hr" />,
};

function markdownStartsWithHeading(markdown: string): boolean {
  return /^\s*#{1,6}\s+\S/m.test(markdown);
}

/**
 * Maps a streamed `mdRenderer` frame onto GFM markdown
 * (same `markdown-*` classes as the Canvas Ask panel).
 */
export const Markdown: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  const markdown = asString(data.markdown ?? data.text).trim();
  const title = frame.title;
  if (!markdown && !title) return null;

  const content = normalizeMarkdownHtml(markdown);
  const showTitle = Boolean(title?.trim()) && !markdownStartsWithHeading(markdown);

  return (
    <div className="markdown-content ask-ai-md" data-ask-ai="mdRenderer">
      {showTitle ? <h2 className="ask-ai-md__title markdown-h2">{title}</h2> : null}
      {content ? (
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {content}
        </ReactMarkdown>
      ) : null}
    </div>
  );
};

export default Markdown;
