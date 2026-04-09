/**
 * XSS Sanitization Utility for Chat Interface
 *
 * Uses DOMPurify to strip dangerous HTML before any chat content is rendered.
 * This prevents Cross-Site Scripting (XSS) attacks where malicious scripts
 * could be injected via user or bot messages.
 *
 * Scope: applies ONLY to chat-related components (messages, bot responses, user input).
 */

import DOMPurify from 'dompurify';

/**
 * Allowed HTML tags for direct chat HTML rendering (SafeHtml component).
 * Restricted to safe inline/block formatting tags only.
 * Dangerous tags such as <script> and <style> are always stripped by DOMPurify.
 */
const ALLOWED_TAGS: string[] = ['b', 'i', 'em', 'strong', 'a', 'p', 'br'];

/**
 * Allowed HTML attributes for the permitted tags.
 * Only href and target are allowed (for <a> links).
 * Event handler attributes (onclick, onerror, etc.) are always stripped.
 */
const ALLOWED_ATTR: string[] = ['href', 'target'];

/**
 * Sanitizes an HTML string to prevent XSS (Cross-Site Scripting) attacks.
 *
 * Use this for rendering arbitrary HTML directly (e.g. via SafeHtml component).
 * DOMPurify parses the HTML and removes all elements and attributes that are
 * not in the allowed lists. Tags such as <script>, <style>, <iframe>, and
 * <object> as well as all inline JS event handlers are always removed.
 *
 * @param content - Raw HTML string from a chat message or API response
 * @returns Sanitized HTML string safe for rendering via dangerouslySetInnerHTML
 *
 * @example
 * sanitizeHtml('<b>Hello</b><script>alert(1)</script>')
 * // → '<b>Hello</b>'
 */
export function sanitizeHtml(content: string): string {
  if (!content) return '';

  // DOMPurify.sanitize is the core XSS-prevention call.
  // ALLOWED_TAGS and ALLOWED_ATTR whitelists restrict output to safe markup only.
  return DOMPurify.sanitize(content, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    // Explicitly forbid <script> and <style> (DOMPurify already does this, but
    // being explicit here documents the intent and adds a second layer of safety).
    FORBID_TAGS: ['script', 'style'],
  });
}

/**
 * Sanitizes a markdown-sourced string before it is parsed by a markdown renderer.
 *
 * Use this in MarkdownRenderer where inline HTML is supported via rehype-raw.
 * The allow-list is broader than sanitizeHtml() so that valid markdown HTML
 * (headings, code, tables, spans, etc.) is preserved after rendering, while
 * truly dangerous tags and all event-handler attributes are still stripped.
 *
 * @param content - Markdown string that may contain embedded raw HTML
 * @returns Sanitized string safe to pass to a markdown renderer that supports raw HTML
 *
 * @example
 * sanitizeMarkdownContent('**Hello** <script>alert(1)</script>')
 * // → '**Hello** '
 */
export function sanitizeMarkdownContent(content: string): string {
  if (!content) return '';

  // DOMPurify strips script/style/iframe and all on* event handlers.
  // We allow a broad set of display tags so markdown-rendered HTML is not broken,
  // but remain strict about forbidding execution contexts.
  return DOMPurify.sanitize(content, {
    // Allow all standard HTML display tags; forbid execution/embedding tags below.
    ALLOWED_TAGS: [
      'b', 'i', 'em', 'strong', 'a', 'p', 'br',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'ul', 'ol', 'li','des',
      'blockquote', 'code', 'pre',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
      'img', 'span', 'div', 'hr',
      'del', 'ins', 'sup', 'sub',
    ],
    ALLOWED_ATTR: ['href', 'target', 'src', 'alt', 'class', 'id', 'rel'],
    // Explicitly forbid dangerous execution/embedding tags.
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button'],
    // Strip on* event handler attributes (onerror, onclick, etc.).
    FORBID_ATTR: ['onerror', 'onclick', 'onload', 'onmouseover', 'onfocus', 'onblur'],
  });
}
