import { useMemo } from 'react';

export interface McpParsedContent {
  uiKind?: string;
  fields?: McpFieldConfig[];
  [key: string]: unknown;
}

export interface McpFieldConfig {
  type: string;
  label?: string;
  name?: string;
  options?: string[];
  action?: string;
  /** API may send !placeholder for text fields */
  placeholder?: string;
  /** Button field may have data = array of { label, action, value } */
  data?: Array<{ label?: string; action?: string; value?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

/** API shape: data.fields, multiselect has data: [{value, label}], button has data: [{label, action, value}] */
function normalizeApiPayload(parsed: Record<string, unknown>): McpParsedContent {
  const rawFields =
    (parsed.data as { fields?: McpFieldConfig[] } | undefined)?.fields ??
    (parsed.fields as McpFieldConfig[] | undefined);
  const fields: McpFieldConfig[] = Array.isArray(rawFields)
    ? rawFields.map((f: McpFieldConfig) => {
        if (f.type === 'multiselect' && Array.isArray(f.data)) {
          const options = (f.data as Array<{ value?: string; label?: string }>).map(
            (d) => d.label ?? d.value ?? ''
          );
          return { ...f, options };
        }
        if (f.type === 'button' && Array.isArray(f.data)) {
          const buttons = (
            f.data as Array<{ label?: string; action?: string; value?: string; Value?: string }>
          ).map((b) => ({ label: b.label, action: b.action, value: b.value ?? b.Value }));
          return { ...f, buttons };
        }
        if (f.type === 'text' && (f as Record<string, unknown>)['!placeholder'] != null) {
          return { ...f, placeholder: (f as Record<string, unknown>)['!placeholder'] as string };
        }
        return f;
      })
    : [];
  return {
    uiKind: (parsed.uiKind as string) ?? (parsed.responseType === 'ui' ? 'inputForm' : undefined),
    fields,
    ...parsed,
  };
}

/**
 * Safely parse MCP message content (stringified JSON).
 * Supports both our shape (uiKind, fields) and API shape (data.fields, multiselect.data, button.data).
 * Returns normalized McpParsedContent or null on error.
 */
export function useMcpParser(content: string | undefined): McpParsedContent | null {
  return useMemo(() => {
    if (content == null || typeof content !== 'string' || content.trim() === '') {
      return null;
    }
    try {
      const parsed = JSON.parse(content) as unknown;
      if (parsed !== null && typeof parsed === 'object') {
        return normalizeApiPayload(parsed as Record<string, unknown>);
      }
      return null;
    } catch {
      return null;
    }
  }, [content]);
}
