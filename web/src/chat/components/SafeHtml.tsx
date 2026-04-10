/**
 * SafeHtml — XSS-safe HTML renderer for chat messages.
 *
 * This component is the ONLY place in the chat interface that uses
 * dangerouslySetInnerHTML. All HTML rendered through this component is first
 * sanitized by DOMPurify (via sanitizeHtml) to prevent Cross-Site Scripting
 * (XSS) attacks.
 *
 * Usage:
 *   <SafeHtml html={messageContent} />
 *
 * Do NOT use dangerouslySetInnerHTML directly in other chat components.
 * Always render HTML chat content through this component.
 */

import React from 'react';

import { sanitizeHtml } from '../utils/sanitize';

interface SafeHtmlProps {
  /** Raw HTML string to render. Will be sanitized by DOMPurify before rendering. */
  html: string;
  /** Optional CSS class name for the wrapper element. */
  className?: string;
}

/**
 * Renders sanitized HTML content inside a <div>.
 *
 * - Input is passed through sanitizeHtml() (DOMPurify) before rendering.
 * - Only the allowed safe tags and attributes defined in sanitize.ts are preserved.
 * - Dangerous tags like <script> and <style> are always removed.
 * - This is the single authoritative source of dangerouslySetInnerHTML in chat UI.
 */
const SafeHtml: React.FC<SafeHtmlProps> = ({ html, className }) => {
  // Sanitize all input via DOMPurify before setting inner HTML.
  // This is the XSS protection boundary for the chat interface.
  const sanitizedHtml = sanitizeHtml(html);

  return (
    // dangerouslySetInnerHTML is intentionally used here and ONLY here in the chat UI.
    // The content is always sanitized via DOMPurify before reaching this point.
<<<<<<< HEAD
=======
    
>>>>>>> 1d3d3458a541a835369102ba28d66f7bb5635100
    <div
      className={className}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  );
};

export default SafeHtml;
