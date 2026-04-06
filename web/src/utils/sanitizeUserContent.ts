import DOMPurify, { type Config } from 'dompurify';

const SANITIZE_OPTIONS: Config = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
  RETURN_TRUSTED_TYPE: false,
};

/**
 * Sanitizes user-generated content before rendering in chat surfaces.
 * Safe for plain text, markdown source, comments, and problem statements.
 */
export function sanitizeUserContent(content: string | null | undefined): string {
  if (!content) {
    return '';
  }

  return DOMPurify.sanitize(content, SANITIZE_OPTIONS) as string;
}
