export const normalizeMarkdown = (text: string): string => {
  if (!text) return text;

  let formatted = text;

  /**
   * ------------------------------------------------
   * 0️⃣ Remove standalone ``` (do not render) — avoids empty code block box on UI
   * ------------------------------------------------
   */
  formatted = formatted.replace(/^\s*```\s*$/gm, ''); // whole line only
  formatted = formatted.replace(/\s+```\s+/g, ' '); // inline: "...</metadata> ``` " -> remove ```
  formatted = formatted.replace(/\s*```\s*$/, ''); // trailing: "text ```" at end of content

  /**
   * ------------------------------------------------
   * 1️⃣ Stream API `<des>…</des>` → synthetic markdown link (remark often drops inline HTML, so we
   *    use `[](chat-inline-des:…)` which parses reliably; MarkdownRenderer renders it as a gray span)
   * ------------------------------------------------
   */
  // Use base64url encoding to avoid markdown-significant characters (e.g. `)`) in the link URL
  const desToLink = (inner: string) =>
    `[](chat-inline-des:${btoa(unescape(encodeURIComponent(inner)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')})`;
  formatted = formatted.replace(
    /&lt;\s*des\s*&gt;([\s\S]*?)&lt;\s*\/\s*des\s*&gt;/gi,
    (_m, inner: string) => desToLink(inner)
  );
  formatted = formatted.replace(/<\s*des\s*>([\s\S]*?)<\s*\/\s*des\s*>/gi, (_m, inner: string) =>
    desToLink(inner)
  );

  /**
   * Single `\n` before a des link is ignored by CommonMark (treated like a space in a paragraph).
   * Insert a markdown hard break: two spaces before that newline.
   */
  formatted = formatted.replace(/([^\r\n]+)\r?\n(\[\]\(chat-inline-des:)/g, '$1  \n$2');

  /**
   * ------------------------------------------------
   * 2️⃣ Normalize spacing
   * ------------------------------------------------
   */
  formatted = formatted.replace(/\n{3,}/g, '\n\n');

  return formatted.trim();
};
