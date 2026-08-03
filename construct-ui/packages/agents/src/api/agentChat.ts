/**
 * Stream chat with a deployed agent — BFF cookie auth.
 * Mirrors web `streamAgentChat` → POST /v1/agents/{id}/chat (SSE).
 */

function getApiBaseUrl(): string {
  const cfg = (globalThis as { __CANVAS_CONFIG__?: Record<string, string> }).__CANVAS_CONFIG__ ?? {};
  const raw =
    cfg.VITE_CANVAS_API_URL ??
    cfg.VITE_API_BASE_URL ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_CANVAS_API_URL : undefined) ??
    (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : undefined) ??
    '';
  return String(raw).replace(/\/$/, '');
}

export type ChatHistoryMessage = {
  role: 'user' | 'assistant';
  content: string;
};

export type StreamAgentChatOptions = {
  a2aContextId?: string;
  onA2AContext?: (contextId: string) => void;
  history?: ChatHistoryMessage[];
};

/**
 * Stream a chat response from a deployed agent via SSE.
 * Returns an AbortController so the caller can cancel.
 */
export function streamAgentChat(
  agentId: string,
  message: string,
  sessionId: string | undefined,
  onChunk: (text: string) => void,
  onDone: () => void,
  onError: (err: string) => void,
  options?: StreamAgentChatOptions,
): AbortController {
  const controller = new AbortController();

  void (async () => {
    try {
      const body: Record<string, unknown> = { message, session_id: sessionId };
      if (options?.a2aContextId) {
        body.a2a_context_id = options.a2aContextId;
      }
      if (options?.history?.length) {
        body.history = options.history;
      }

      const res = await fetch(
        `${getApiBaseUrl()}/v1/agents/${encodeURIComponent(agentId)}/chat`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            'Accept-Language': 'en',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        },
      );

      if (!res.ok || !res.body) {
        onError(`HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        if (controller.signal.aborted) break;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const raw = line.slice(6).trim();
          if (raw === '[DONE]') {
            onDone();
            return;
          }
          try {
            const data = JSON.parse(raw) as {
              type: string;
              content?: string;
              context_id?: string;
            };
            if (data.type === 'content' && data.content) onChunk(data.content);
            if (data.type === 'error') onError(data.content ?? 'Stream error');
            if (data.type === 'a2a_context' && data.context_id && options?.onA2AContext) {
              options.onA2AContext(data.context_id);
            }
          } catch {
            // ignore malformed chunks
          }
        }
      }
      onDone();
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        onError((err as Error).message);
      }
    }
  })();

  return controller;
}
