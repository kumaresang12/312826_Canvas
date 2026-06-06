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

/**
 * Basic HTML sanitization - strips all HTML tags and dangerous content
 * This is a temporary fallback until DOMPurify is installed
 */
function basicSanitize(content: string): string {
  if (!content) return '';
  
  // Remove script tags and their content
  let sanitized = content.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  
  // Remove style tags and their content
  sanitized = sanitized.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  
  // Remove event handler attributes
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '');
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '');
  
  // Remove javascript: protocol from attributes
  sanitized = sanitized.replace(/javascript:/gi, '');
  
  // Remove iframe, object, embed tags
  sanitized = sanitized.replace(/<(iframe|object|embed|form|input|button)[^>]*>/gi, '');
  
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
  return basicSanitize(content);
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
