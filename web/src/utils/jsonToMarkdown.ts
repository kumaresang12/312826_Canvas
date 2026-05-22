/**
 * jsonToMarkdown
 *
 * Converts a plain JSON object into a readable markdown string.
 * Used to render structured step outputs (e.g. Generate Fix Plan) via the
 * existing ReactMarkdown pipeline – no custom React components needed.
 */

import { decodeStreamText } from './streamDecoder';

function hasEscapedSequences(value: string): boolean {
  return /\\(?:n|r|t|f|b|u[0-9a-fA-F]{4}|"|'|\\)/.test(value);
}

function decodeForDisplay(value: string): string {
  if (!hasEscapedSequences(value)) return value;
  return decodeStreamText(value);
}

/** Convert snake_case / camelCase key to Title Case label */
function keyToLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Keys whose string values should be wrapped in a fenced code block */
function isCodeKey(key: string): boolean {
  const k = key.toLowerCase();
  return k.includes('snippet') || k.includes('code') || k.includes('script') ||
    k.includes('diff') || k.includes('patch') || k.includes('command');
}

function valueToMarkdown(key: string, value: unknown, depth: number): string {
  if (value === null || value === undefined) return '';

  const heading = '#'.repeat(Math.min(depth + 2, 6));

  if (Array.isArray(value)) {
    return value
      .map((item) =>
        item && typeof item === 'object'
          ? objectToMarkdown(item as Record<string, unknown>, depth + 1)
          : `- ${typeof item === 'string' ? decodeForDisplay(item) : String(item)}`
      )
      .join('\n\n---\n\n');
  }

  if (typeof value === 'object') {
    return objectToMarkdown(value as Record<string, unknown>, depth + 1);
  }

  const str = decodeForDisplay(String(value));

  if (isCodeKey(key)) {
    // Guess language from path context or leave blank
    return `\`\`\`\n${str}\n\`\`\``;
  }

  return str;
}

function objectToMarkdown(obj: Record<string, unknown>, depth = 0): string {
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      const label = keyToLabel(k);
      const heading = '#'.repeat(Math.min(depth + 2, 6));
      const body = valueToMarkdown(k, v, depth);
      if (!body.trim()) return '';
      return `${heading} ${label}\n\n${body}`;
    })
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Try to extract and convert a JSON visualization from a markdown string.
 * Returns the converted markdown string, or null if the content isn't JSON.
 */
export function tryConvertJsonToMarkdown(content: string): string | null {
  if (!content || typeof content !== 'string') return null;
  const trimmed = content
    .replace(/^\uFEFF/, '')
    .replace(/^[\u200B-\u200D\u2060]+/, '')
    .trim();

  const candidates: string[] = [];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]+?)\s*```/i);
  if (fenced?.[1]) candidates.push(fenced[1].trim());
  candidates.push(trimmed);

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1).trim());
  }

  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return objectToMarkdown(parsed as Record<string, unknown>);
      }
      if (typeof parsed === 'string') {
        const reparsed = JSON.parse(parsed);
        if (reparsed && typeof reparsed === 'object' && !Array.isArray(reparsed)) {
          return objectToMarkdown(reparsed as Record<string, unknown>);
        }
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}
