/**
 * Per-chat store for MCP UI messages that are classified as canvas-rendered
 * (large/visualization components: table, dashboard, graph, diagram, etc.)
 *
 * Small chat components (button, inputForm, checkbox…) stay in the chat panel.
 * Large canvas components are stored here so Canvas.tsx can render them in the
 * canvas area, keyed by chatSessionId so tab switching shows the correct content.
 */

import { create } from 'zustand';

export interface CanvasMcpEntry {
  /** Stable message id from session state */
  messageId: string;
  /** Stringified JSON MCP UI payload */
  content: string;
  /** Parsed uiKind from the payload (e.g. 'table', 'dashboard') */
  uiKind: string | undefined;
  /** Timestamp of when this entry arrived */
  receivedAt: number;
}

interface CanvasMcpState {
  /** All canvas-targeted MCP entries, keyed by chat session id */
  entriesByChatId: Record<string, CanvasMcpEntry[]>;

  /** Add a new canvas MCP entry for a chat session (deduplicates by messageId) */
  addEntry: (chatSessionId: string, entry: CanvasMcpEntry) => void;

  /** Get all canvas MCP entries for a chat session (latest last) */
  getEntries: (chatSessionId: string) => CanvasMcpEntry[];

  /** Remove all canvas MCP entries for a chat session (e.g. on tab close) */
  clearEntries: (chatSessionId: string) => void;
}

export const useCanvasMcpStore = create<CanvasMcpState>((set, get) => ({
  entriesByChatId: {},

  addEntry: (chatSessionId, entry) => {
    set((state) => {
      const existing = state.entriesByChatId[chatSessionId] ?? [];
      // Deduplicate: replace if same messageId already present
      const deduped = existing.filter((e) => e.messageId !== entry.messageId);
      return {
        entriesByChatId: {
          ...state.entriesByChatId,
          [chatSessionId]: [...deduped, entry],
        },
      };
    });
  },

  getEntries: (chatSessionId) => get().entriesByChatId[chatSessionId] ?? [],

  clearEntries: (chatSessionId) => {
    set((state) => {
      const next = { ...state.entriesByChatId };
      delete next[chatSessionId];
      return { entriesByChatId: next };
    });
  },
}));
