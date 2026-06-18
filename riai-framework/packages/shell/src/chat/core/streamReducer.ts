/**
 * chat/core — the pure streaming reducer.
 *
 * The extracted heart of the real `useSession` streaming state machine,
 * modelled as a pure `(state, event) => state` function. No React, no timers,
 * no I/O — fully unit-testable.
 */
import type { ChatMessage } from '../contracts';
import type { SessionData, StreamEvent } from './types';

export const initialSession = (sessionId: string): SessionData => ({
  sessionId,
  messages: [],
  isStreaming: false,
});

function appendText(message: ChatMessage, text: string): ChatMessage {
  const parts = [...message.parts];
  const last = parts[parts.length - 1];
  if (last && last.kind === 'text') {
    parts[parts.length - 1] = { kind: 'text', text: last.text + text };
  } else {
    parts.push({ kind: 'text', text });
  }
  return { ...message, parts };
}

export function chatReducer(state: SessionData, event: StreamEvent): SessionData {
  switch (event.type) {
    case 'user_message':
      return { ...state, messages: [...state.messages, event.message] };

    case 'stream_start':
      return {
        ...state,
        isStreaming: true,
        messages: [
          ...state.messages,
          { id: event.messageId, role: 'assistant', parts: [], createdAt: event.at, streaming: true },
        ],
      };

    case 'content':
      return {
        ...state,
        messages: state.messages.map((m) => (m.id === event.messageId ? appendText(m, event.text) : m)),
      };

    case 'link':
      return {
        ...state,
        messages: state.messages.map((m) =>
          m.id === event.messageId ? { ...m, parts: [...m.parts, { kind: 'link', url: event.url, label: event.label }] } : m,
        ),
      };

    case 'stream_end':
      return {
        ...state,
        isStreaming: false,
        messages: state.messages.map((m) => (m.id === event.messageId ? { ...m, streaming: false } : m)),
      };
  }
}
