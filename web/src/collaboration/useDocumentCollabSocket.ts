/**
 * Low-level WebSocket hook for real-time document collaboration.
 *
 * Unlike the canvas-specific `use-websocket.ts` (JSON-only), this hook
 * handles both:
 *   • Binary frames — Yjs state-vector / update payloads (ArrayBuffer)
 *   • Text frames   — JSON presence / system messages
 *
 * Authentication: Bearer token is passed as a query parameter
 * (`?token=<jwt>`). If the backend later supports the WS sub-protocol
 * approach, only this file needs to change.
 *
 * Reconnect: exponential back-off capped at MAX_RECONNECT_DELAY_MS,
 * up to MAX_RECONNECT_ATTEMPTS. Pass reconnect=false to disable.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import { getCollabWsBaseUrl } from "../config/runtime";
import type { CollabConnectionStatus, CollabJsonMessage } from "./types";

const MAX_RECONNECT_ATTEMPTS = 6;
const BASE_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 30_000;
const PING_INTERVAL_MS = 25_000;

function normalizeSocketToken(value: string): string {
  return value.replace(/^Bearer\s+/i, "").trim();
}

export interface UseDocumentCollabSocketOptions {
  /** step_uuid used as the document key */
  docId: string;
  /** JWT access token for auth query param */
  token: string;
  /** Whether to attempt reconnection on disconnect (default true) */
  reconnect?: boolean;
  /** Called when a binary Yjs frame arrives from the server */
  onBinaryMessage?: (data: ArrayBuffer) => void;
  /** Called when a JSON system/presence message arrives */
  onJsonMessage?: (message: CollabJsonMessage) => void;
}

export interface UseDocumentCollabSocketReturn {
  connectionStatus: CollabConnectionStatus;
  /** Send a binary Yjs update to the server */
  sendBinary: (data: Uint8Array) => void;
  /** Send a JSON frame to the server */
  sendJson: (message: object) => void;
  disconnect: () => void;
  reconnectNow: () => void;
}

export function useDocumentCollabSocket(
  options: UseDocumentCollabSocketOptions,
): UseDocumentCollabSocketReturn {
  const {
    docId,
    token,
    reconnect = true,
    onBinaryMessage,
    onJsonMessage,
  } = options;
  const normalizedToken = normalizeSocketToken(token);

  const [connectionStatus, setConnectionStatus] =
    useState<CollabConnectionStatus>("connecting");

  const wsRef = useRef<WebSocket | null>(null);
  const attemptsRef = useRef(0);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  // Keep callbacks in refs so event handlers never capture stale values.
  const onBinaryRef = useRef(onBinaryMessage);
  const onJsonRef = useRef(onJsonMessage);
  useEffect(() => {
    onBinaryRef.current = onBinaryMessage;
  }, [onBinaryMessage]);
  useEffect(() => {
    onJsonRef.current = onJsonMessage;
  }, [onJsonMessage]);

  const clearTimers = useCallback(() => {
    if (pingTimerRef.current !== null) {
      clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeSocket = useCallback(() => {
    const ws = wsRef.current;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onclose = null;
      ws.onerror = null;
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        ws.close(1000, "cleanup");
      }
      wsRef.current = null;
    }
    clearTimers();
  }, [clearTimers]);

  const connect = useCallback(() => {
    if (!mountedRef.current) return;
    if (!docId || !normalizedToken) {
      setConnectionStatus("disconnected");
      return;
    }

    closeSocket();
    setConnectionStatus(
      attemptsRef.current > 0 ? "reconnecting" : "connecting",
    );

    const base = getCollabWsBaseUrl();
    if (!base) {
      setConnectionStatus("error");
      return;
    }

    const url = `${base}/ws/documents/${encodeURIComponent(docId)}?token=${encodeURIComponent(normalizedToken)}`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
    } catch {
      setConnectionStatus("error");
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      if (!mountedRef.current) return;
      attemptsRef.current = 0;
      setConnectionStatus("connected");

      // Heartbeat ping (JSON)
      pingTimerRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping" }));
        }
      }, PING_INTERVAL_MS);
    };

    ws.onmessage = (event: MessageEvent) => {
      if (!mountedRef.current) return;

      if (event.data instanceof ArrayBuffer) {
        onBinaryRef.current?.(event.data);
        return;
      }

      if (typeof event.data === "string") {
        try {
          const parsed = JSON.parse(event.data) as CollabJsonMessage;
          onJsonRef.current?.(parsed);
        } catch {
          // Non-JSON text frame — ignore gracefully
        }
      }
    };

    ws.onerror = () => {
      // onclose will fire right after; reconnect logic lives there.
      setConnectionStatus("error");
    };

    ws.onclose = (event: CloseEvent) => {
      if (!mountedRef.current) return;
      clearTimers();
      wsRef.current = null;

      if (!reconnect || event.code === 1000) {
        setConnectionStatus("disconnected");
        return;
      }

      attemptsRef.current += 1;
      if (attemptsRef.current > MAX_RECONNECT_ATTEMPTS) {
        setConnectionStatus("disconnected");
        return;
      }

      setConnectionStatus("reconnecting");

      const delay = Math.min(
        BASE_RECONNECT_DELAY_MS * 2 ** (attemptsRef.current - 1),
        MAX_RECONNECT_DELAY_MS,
      );
      reconnectTimerRef.current = setTimeout(connect, delay);
    };
  }, [docId, normalizedToken, reconnect, closeSocket, clearTimers]);

  // Connect on mount / when key props change; disconnect on unmount.
  useEffect(() => {
    mountedRef.current = true;
    attemptsRef.current = 0;
    connect();

    return () => {
      mountedRef.current = false;
      closeSocket();
    };
  }, [docId, normalizedToken]);

  const sendBinary = useCallback((data: Uint8Array) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(data);
    }
  }, []);

  const sendJson = useCallback((message: object) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }, []);

  const disconnect = useCallback(() => {
    attemptsRef.current = MAX_RECONNECT_ATTEMPTS + 1; // suppress reconnect
    closeSocket();
    setConnectionStatus("disconnected");
  }, [closeSocket]);

  const reconnectNow = useCallback(() => {
    attemptsRef.current = 0;
    connect();
  }, [connect]);

  return { connectionStatus, sendBinary, sendJson, disconnect, reconnectNow };
}
