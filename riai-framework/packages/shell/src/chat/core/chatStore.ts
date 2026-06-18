/**
 * chat/core — the store that wires reducer + transport port + channel.
 *
 * Layering: chatReducer (pure) → store (state + side effects) → hook (React).
 * Collaborators are injected (`createChatStore(deps)`) so the backend client,
 * a mock, or a test fake are all interchangeable.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { ChatMessage, JourneyChannel, JourneyEvent } from '../contracts';
import { chatReducer, initialSession } from './streamReducer';
import type { SessionData } from './types';
import type { ChatTransport } from './transport';

let seq = 0;
const defaultId = (p: string) => `${p}_${Date.now().toString(36)}_${(seq++).toString(36)}`;

export interface ChatStoreState extends SessionData {
  draft: string;
  setDraft: (v: string) => void;
  sendMessage: (text?: string) => void;
  reset: () => void;
}

export interface ChatStoreDeps {
  sessionId: string;
  channel: JourneyChannel;
  transport: ChatTransport;
  idGen?: (prefix: string) => string;
}

export type ChatStore = UseBoundStore<StoreApi<ChatStoreState>>;

export function createChatStore(deps: ChatStoreDeps): ChatStore {
  const newId = deps.idGen ?? defaultId;
  let active: { cancel: () => void } | null = null;

  return create<ChatStoreState>((set, get) => ({
    ...initialSession(deps.sessionId),
    draft: '',

    setDraft: (v) => set({ draft: v }),

    reset: () => {
      active?.cancel();
      active = null;
      set({ ...initialSession(deps.sessionId), draft: '' });
    },

    sendMessage: (text) => {
      const content = (text ?? get().draft).trim();
      if (!content || get().isStreaming) return;

      const userMessage: ChatMessage = {
        id: newId('msg'),
        role: 'user',
        parts: [{ kind: 'text', text: content }],
        createdAt: Date.now(),
      };
      set((s) => chatReducer(s, { type: 'user_message', message: userMessage }));
      set({ draft: '' });

      const assistantMessageId = newId('msg');
      active = deps.transport.send({ text: content, assistantMessageId }, (e) => {
        if (e.type === 'system') {
          deps.channel.publish({ ...e.directive, chatSessionId: deps.sessionId } as JourneyEvent);
          return;
        }
        set((s) => chatReducer(s, e));
      });
    },
  }));
}
