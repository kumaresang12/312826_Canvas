/**
 * jsonToMarkdown
 *
 * Converts a plain JSON object into a readable markdown string.
 * Used to render structured step outputs (e.g. Generate Fix Plan) via the
 * existing ReactMarkdown pipeline – no custom React components needed.
 */

import { decodeStreamText } from './streamDecoder';

function indentMarkdown(value: string, spaces: number): string {
  const indent = ' '.repeat(spaces);
  return value
    .split('\n')
    .map((line) => (line.length > 0 ? `${indent}${line}` : line))
    .join('\n');
}

function normalizeDisplayText(value: string): string {
  const decoded = /\\(?:n|r|t|f|b|u[0-9a-fA-F]{4}|"|'|\\)/.test(value)
    ? decodeStreamText(value)
    : value;
  const trimmed = decoded.trim();
  // Strip outer triple-backtick fences
  const fenced = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\s*([\s\S]*?)\s*```$/);
  if (fenced?.[1]) return fenced[1].trim();
  // Strip outer single-backtick wrapping (inline code values from API)
  const inlined = trimmed.match(/^`([^`]+)`$/);
  if (inlined?.[1]) return inlined[1].trim();

  // Strip line-level inline-code wrappers so markdown prose does not render
  // with nested code backgrounds inside block containers.
  return trimmed
    .split('\n')
    .map((line) => {
      const lineTrimmed = line.trim();
      const inlineLine = lineTrimmed.match(/^`([^`]+)`$/);
      if (!inlineLine?.[1]) return line;

      const leading = line.match(/^\s*/)?.[0] ?? '';
      const trailing = line.match(/\s*$/)?.[0] ?? '';
      return `${leading}${inlineLine[1]}${trailing}`;
    })
    .join('\n');
}

function renderObjectFieldLabel(key: string, value: unknown, depth: number): string {
  const indent = '  '.repeat(depth);
  const label = keyToLabel(key);

  if (typeof value === 'string') {
    const text = normalizeDisplayText(value);
    if (!text) return '';
    // Only use a code fence for actual code keys whose content doesn't look like markdown
    if (isCodeKey(key) && !looksLikeMarkdown(text)) {
      return `${indent}- **${label}:**\n\n${indentMarkdown(`\`\`\`\n${text}\n\`\`\``, (depth + 1) * 2)}`;
    }
    if (text.length > 120 || text.includes('\n')) {
      return `${indent}- **${label}:**\n\n${indentMarkdown(text, (depth + 1) * 2)}`;
    }
    return `${indent}- **${label}:** ${text}`;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return `${indent}- **${label}:** ${String(value)}`;
  }

  return '';
}

function renderArrayValue(value: unknown[], depth: number): string {
  const indent = '  '.repeat(depth);
  const lines = value
    .map((item) => {
      if (item === null || item === undefined || item === '') return '';

      if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
        return `${indent}- ${typeof item === 'string' ? normalizeDisplayText(item) : String(item)}`;
      }

      if (Array.isArray(item)) {
        return renderArrayValue(item, depth + 1);
      }

      const nested = objectToMarkdown(item as Record<string, unknown>, depth + 1);
      if (!nested.trim()) return '';
      return `${indent}-\n${indentMarkdown(nested, 2)}`;
    })
    .filter(Boolean);

  return lines.join('\n');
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

/** Returns true when the string looks like markdown prose, not raw code */
function looksLikeMarkdown(text: string): boolean {
  return /(^#{1,6}\s|^[-*]\s|^\d+\.\s|\*\*|__)/m.test(text);
}

function _valueToMarkdown(key: string, value: unknown, depth: number): string {
  if (value === null || value === undefined) return '';

  if (Array.isArray(value)) {
    return renderArrayValue(value, depth);
  }

  if (typeof value === 'object') {
    return objectToMarkdown(value as Record<string, unknown>, depth + 1);
  }

  return renderObjectFieldLabel(key, value, depth);
}

function objectToMarkdown(obj: Record<string, unknown>, depth = 0): string {
  const entries = Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => {
      const label = keyToLabel(k);

      if (depth === 0) {
        // For scalars at root level, render the value as plain text (heading already provides the label).
        let body: string;
        if (Array.isArray(v)) {
          body = renderArrayValue(v, 0);
        } else if (typeof v === 'object') {
          body = objectToMarkdown(v as Record<string, unknown>, 1);
        } else if (isCodeKey(k) && typeof v === 'string' && !looksLikeMarkdown(normalizeDisplayText(v))) {
          body = `\`\`\`\n${normalizeDisplayText(v)}\n\`\`\``;
        } else {
          body = normalizeDisplayText(String(v));
        }
        if (!body.trim()) return '';
        return `## ${label}\n\n${body}`;
      }

      if (Array.isArray(v)) {
        const body = renderArrayValue(v, depth);
        if (!body.trim()) return '';
        return `${'  '.repeat(depth)}- **${label}:**\n\n${body}`;
      }

      if (typeof v === 'object') {
        const body = objectToMarkdown(v as Record<string, unknown>, depth + 1);
        if (!body.trim()) return '';
        return `${'  '.repeat(depth)}### ${label}\n\n${body}`;
      }

      const body = renderObjectFieldLabel(k, v, depth);
      return body.trim();
    })
    .filter(Boolean);

  return entries.join('\n\n');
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
