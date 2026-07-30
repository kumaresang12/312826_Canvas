/** One streamed mcp-ui frame: `{ uiKind, title?, data? }`. */
export type StreamFrame = {
  uiKind?: string;
  title?: string | null;
  data?: unknown;
  responseType?: string;
  [key: string]: unknown;
};

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}
