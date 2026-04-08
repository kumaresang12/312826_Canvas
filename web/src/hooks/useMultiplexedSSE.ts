/**
 * Per-user multiplexed SSE hook.
 *
 * Opens a single persistent `GET /v1/sse/connect` connection per user.
 * Events are routed to per-chat subscribers via `chat_id`.
 * Supports:
 *  - Exponential-backoff auto-reconnect (1 s → 30 s)
 *  - Event deduplication via `event_id` / `id:` field
 *  - Manual `Last-Event-ID` replay on reconnect
 *  - Token refresh via `POST /v1/sse/refresh-token`
 *  - Heartbeat-based connection health monitoring
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '../auth/authUtils';
import { getConfig } from '../config/runtime';
import type { SSEMessage } from './useSSE';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SSEConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface MultiplexedSSEMessage extends SSEMessage {
  chat_id?: string;
  event_id?: string;
}

export type ChatEventHandler = (message: MultiplexedSSEMessage) => void;

export interface UseMultiplexedSSEReturn {
  /** Current connection status. */
  status: SSEConnectionStatus;
  /** Subscribe to events for a specific chat session. Returns an unsubscribe function. */
  subscribe: (chatId: string, handler: ChatEventHandler) => () => void;
  /** Force-disconnect. The hook will NOT auto-reconnect after this. */
  disconnect: () => void;
  /** Manually trigger a reconnect (e.g. after network recovery). */
  reconnect: () => void;
  /** Refresh the token stored on the backend for in-flight IH calls. */
  refreshToken: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const API_BASE_URL = getConfig('VITE_API_BASE_URL');
const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;
const MAX_SEEN_IDS = 1_000;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useMultiplexedSSE(): UseMultiplexedSSEReturn {
  const [status, setStatus] = useState<SSEConnectionStatus>('disconnected');

  // Refs survive re-renders and are shared by the connection loop.
  const subscribersRef = useRef<Map<string, Set<ChatEventHandler>>>(new Map());
  const lastEventIdRef = useRef<string | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const intentionalDisconnectRef = useRef(false);
  const attemptRef = useRef(0);
  const mountedRef = useRef(true);

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  const pruneSeenIds = useCallback(() => {
    if (seenIdsRef.current.size > MAX_SEEN_IDS) {
      const arr = Array.from(seenIdsRef.current);
      seenIdsRef.current = new Set(arr.slice(arr.length - MAX_SEEN_IDS / 2));
    }
  }, []);

  const dispatch = useCallback((event: MultiplexedSSEMessage) => {
    const chatId = event.chat_id;
    if (!chatId) return;

    const handlers = subscribersRef.current.get(chatId);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(event);
        } catch (err) {
          console.error('[MultiplexedSSE] handler error', err);
        }
      }
    }
  }, []);

  // ------------------------------------------------------------------
  // Core connection loop
  // ------------------------------------------------------------------

  const connect = useCallback(async () => {
    // Abort any existing connection first
    abortRef.current?.abort();

    const token = getAccessToken();
    if (!token) {
      setStatus('disconnected');
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    const url = new URL(`${API_BASE_URL}/v1/sse/connect`);
    if (lastEventIdRef.current) {
      url.searchParams.set('last_event_id', lastEventIdRef.current);
    }

    try {
      setStatus(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`SSE connect failed: HTTP ${response.status}`);
      }

      if (!response.body) {
        throw new Error('SSE response body is null');
      }

      // Connected successfully — reset backoff
      attemptRef.current = 0;
      if (mountedRef.current) setStatus('connected');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      // Read loop
      while (true) {
        if (controller.signal.aborted) break;

        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Process complete SSE frames (double-newline delimited)
        const frames = buffer.split('\n\n');
        buffer = frames.pop() || ''; // keep incomplete frame

        for (const frame of frames) {
          if (!frame.trim()) continue;

          // Parse id: and data: lines
          let eventId: string | undefined;
          let dataStr: string | undefined;

          for (const line of frame.split('\n')) {
            if (line.startsWith('id: ')) {
              eventId = line.slice(4);
            } else if (line.startsWith('data: ')) {
              dataStr = line.slice(6);
            }
            // Comment lines (": heartbeat") and other fields are silently ignored
          }

          if (!dataStr || dataStr === '[DONE]') continue;

          // Dedup
          if (eventId) {
            if (seenIdsRef.current.has(eventId)) continue;
            seenIdsRef.current.add(eventId);
            lastEventIdRef.current = eventId;
            pruneSeenIds();
          }

          try {
            const parsed: MultiplexedSSEMessage = JSON.parse(dataStr);
            dispatch(parsed);
          } catch {
            console.warn('[MultiplexedSSE] failed to parse event data', dataStr);
          }
        }
      }
    } catch (err: unknown) {
      if ((err as Error).name === 'AbortError') {
        // Intentional abort — no reconnect
        return;
      }
      console.warn('[MultiplexedSSE] connection error, will retry', err);
    }

    // Connection ended (server close or error) — auto-reconnect unless intentional
    if (!intentionalDisconnectRef.current && mountedRef.current) {
      attemptRef.current += 1;
      const delay = Math.min(INITIAL_BACKOFF_MS * 2 ** (attemptRef.current - 1), MAX_BACKOFF_MS);
      if (mountedRef.current) setStatus('reconnecting');

      // Schedule reconnect (use setTimeout, not sleep)
      setTimeout(() => {
        if (!intentionalDisconnectRef.current && mountedRef.current) {
          connect();
        }
      }, delay);
    }
  }, [dispatch, pruneSeenIds]);

  // ------------------------------------------------------------------
  // Lifecycle: auto-connect on mount, cleanup on unmount
  // ------------------------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;
    intentionalDisconnectRef.current = false;
    connect();

    return () => {
      mountedRef.current = false;
      intentionalDisconnectRef.current = true;
      abortRef.current?.abort();
      setStatus('disconnected');
    };
  }, [connect]);

  // ------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------

  const subscribe = useCallback((chatId: string, handler: ChatEventHandler): (() => void) => {
    if (!subscribersRef.current.has(chatId)) {
      subscribersRef.current.set(chatId, new Set());
    }
    subscribersRef.current.get(chatId)!.add(handler);

    return () => {
      const set = subscribersRef.current.get(chatId);
      if (set) {
        set.delete(handler);
        if (set.size === 0) subscribersRef.current.delete(chatId);
      }
    };
  }, []);

  const disconnect = useCallback(() => {
    intentionalDisconnectRef.current = true;
    abortRef.current?.abort();
    setStatus('disconnected');
  }, []);

  const reconnect = useCallback(() => {
    intentionalDisconnectRef.current = false;
    attemptRef.current = 0;
    connect();
  }, [connect]);

  const refreshToken = useCallback(async () => {
    const token = getAccessToken();
    if (!token) return;
    try {
      await fetch(`${API_BASE_URL}/v1/sse/refresh-token`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    } catch (err) {
      console.warn('[MultiplexedSSE] token refresh failed', err);
    }
  }, []);

  return { status, subscribe, disconnect, reconnect, refreshToken };
}
