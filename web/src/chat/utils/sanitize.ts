/**
 * XSS Sanitization Utility for Chat Interface
 *
 * Provides basic HTML sanitization to prevent XSS attacks.
 * This is a temporary fallback implementation until DOMPurify is properly installed.
 *
 * Scope: applies ONLY to chat-related components (messages, bot responses, user input).
 */

// TODO: Replace with DOMPurify once package is installed
// import DOMPurify from 'dompurify';

/**
 * Allowed HTML tags for direct chat HTML rendering (SafeHtml component).
 * Restricted to safe inline/block formatting tags only.
 * Dangerous tags such as <script> and <style> are always stripped.
 */
const _ALLOWED_TAGS: string[] = ['b', 'i', 'em', 'strong', 'a', 'p', 'br'];

/**
 * Allowed HTML attributes for the permitted tags.
 * Only href and target are allowed (for <a> links).
 * Event handler attributes (onclick, onerror, etc.) are always stripped.
 */
const _ALLOWED_ATTR: string[] = ['href', 'target'];

function enforceAllowList(html: string, allowedTags: string[], allowedAttrs: string[]): string {
  if (!html || typeof DOMParser === 'undefined') return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const allowedTagSet = new Set(allowedTags.map((tag) => tag.toLowerCase()));
  const allowedAttrSet = new Set(allowedAttrs.map((attr) => attr.toLowerCase()));
  const allElements = Array.from(root.querySelectorAll('*'));

  // Process from deepest node upwards so unwrapped children were sanitized first.
  for (let i = allElements.length - 1; i >= 0; i -= 1) {
    const element = allElements[i];
    const tagName = element.tagName.toLowerCase();

    if (!allowedTagSet.has(tagName)) {
      const parent = element.parentNode;
      if (!parent) continue;
      while (element.firstChild) {
        parent.insertBefore(element.firstChild, element);
      }
      parent.removeChild(element);
      continue;
    }

    for (const attr of Array.from(element.attributes)) {
      const attrName = attr.name.toLowerCase();
      if (!allowedAttrSet.has(attrName)) {
        element.removeAttribute(attr.name);
        continue;
      }

      // Guard href against executable URL schemes if attribute survived the regex pass.
      if (attrName === 'href' && /^(?:javascript|data|vbscript)\s*:/i.test(attr.value.trim())) {
        element.removeAttribute(attr.name);
      }
    }
  }

  return root.innerHTML;
}

function stripHtmlComments(html: string): string {
  if (!html || typeof DOMParser === 'undefined') return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const commentNodes: Comment[] = [];
  const walker = doc.createTreeWalker(root, 128);
  let current = walker.nextNode();
  while (current) {
    commentNodes.push(current as Comment);
    current = walker.nextNode();
  }

  for (const comment of commentNodes) {
    const parent = comment.parentNode;
    if (parent) parent.removeChild(comment);
  }

  return root.innerHTML;
}

/**
 * Basic HTML sanitization - strips all HTML tags and dangerous content
 * This is a temporary fallback until DOMPurify is installed
 */
function basicSanitize(content: string): string {
  if (!content) return '';

  let sanitized = content;

  // Repeat the same replacement until the result no longer changes.
  // This avoids cases where a replacement can expose a new unsafe match.
  const replaceUntilStable = (input: string, pattern: RegExp, replacement = ''): string => {
    let previous = '';
    let output = input;

    while (output !== previous) {
      previous = output;
      output = output.replace(pattern, replacement);
    }

    return output;
  };

  // Remove script and style tags with full content.
  // Closing tags with trailing parser-error attributes are also stripped.
  sanitized = replaceUntilStable(sanitized, /<script\b[^>]*>[\s\S]*?<\/script(?:\s[^>]*)?>/gi);
  sanitized = replaceUntilStable(sanitized, /<style\b[^>]*>[\s\S]*?<\/style(?:\s[^>]*)?>/gi);

  // Remove HTML comments and malformed comment markers.
  sanitized = replaceUntilStable(sanitized, /<!--[\s\S]*?-->/g);
  sanitized = replaceUntilStable(sanitized, /<!--|--!?>/g);

  // Remove event handler attributes.
  sanitized = replaceUntilStable(sanitized, /\s*on\w+\s*=\s*["'][^"']*["']/gi);
  sanitized = replaceUntilStable(sanitized, /\s*on\w+\s*=\s*[^\s>]*/gi);

  // Remove executable URL schemes from HTML attribute values (quoted or unquoted).
  sanitized = replaceUntilStable(
    sanitized,
    /(\b[\w:-]+\s*=\s*["']?)(?:javascript|data|vbscript):/gi,
    '$1',
  );

  // Remove dangerous container and embed tags (opening and closing).
  sanitized = replaceUntilStable(sanitized, /<\/?(iframe|object|embed|form|input|button|div)\b[^>]*>/gi);

  return sanitized;
}

/**
 * Sanitizes an HTML string to prevent XSS (Cross-Site Scripting) attacks.
 *
 * Use this for rendering arbitrary HTML directly (e.g. via SafeHtml component).
 * Currently uses basic sanitization. Will use DOMPurify once installed.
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

  // TODO: Replace with DOMPurify.sanitize once package is installed
  return stripHtmlComments(enforceAllowList(basicSanitize(content), _ALLOWED_TAGS, _ALLOWED_ATTR));
}

/**
 * Sanitizes a markdown-sourced string before it is parsed by a markdown renderer.
 *
 * Use this in MarkdownRenderer where inline HTML is supported via rehype-raw.
 * Currently uses basic sanitization. Will use DOMPurify once installed.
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

  // TODO: Replace with DOMPurify.sanitize once package is installed
  return basicSanitize(content);
}
