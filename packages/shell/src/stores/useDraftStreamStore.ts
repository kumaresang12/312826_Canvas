import { create } from 'zustand';

import type { SSEMessage } from '../hooks/useSSE';

/** Handlers to feed draft PUT stream into chat panel. */
export interface DraftStreamHandlers {
  processSSEMessage: (event: SSEMessage) => void;
  startUploadStream: () => void;
  clearUploadStreaming: () => void;
  failUploadStream: () => void;
}

/**
 * Store for SSE streaming used when displaying draft PUT response in chat.
 * AppShell wires handlers so JourneyFlowDiagramReactFlowView and StepsList
 * can show the LLM stream in the chat panel.
 */
export interface DraftStreamStore {
  handlers: DraftStreamHandlers | null;
  wireDraftStream: (opts: DraftStreamHandlers | null) => void;
}

export const useDraftStreamStore = create<DraftStreamStore>((set) => ({
  handlers: null,
  wireDraftStream: (opts) => set({ handlers: opts }),
}));
