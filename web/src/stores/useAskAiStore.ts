import { create } from 'zustand';

export interface AskAiBlockPagination {
  page: number;
  pageSize: number;
  total: number;
  pageTotal: number;
}

export interface AskAiBlockMetadata {
  title?: string;
  xAxis?: string;
  height?: number;
  series?: Array<{ dataKey: string; color: string }>;
}

export interface AskAiBlock {
  id: string;
  uiKind: string;
  title?: string;
  data: unknown;
  pagination?: AskAiBlockPagination;
  metadata?: AskAiBlockMetadata;
}

interface AskAiStore {
  blocksByChatId: Record<string, AskAiBlock[]>;
  addBlock: (chatSessionId: string, block: AskAiBlock) => void;
  clearBlocks: (chatSessionId: string) => void;
}

export const useAskAiStore = create<AskAiStore>((set) => ({
  blocksByChatId: {},

  addBlock: (chatSessionId, block) =>
    set((state) => ({
      blocksByChatId: {
        ...state.blocksByChatId,
        [chatSessionId]: [...(state.blocksByChatId[chatSessionId] ?? []), block],
      },
    })),

  clearBlocks: (chatSessionId) =>
    set((state) => ({
      blocksByChatId: {
        ...state.blocksByChatId,
        [chatSessionId]: [],
      },
    })),
}));
