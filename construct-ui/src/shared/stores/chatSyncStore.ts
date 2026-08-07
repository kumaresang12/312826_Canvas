import { create } from 'zustand';

/**
 * Cross-cutting store for synchronizing chat mutations (rename, delete) across
 * the application — e.g. sidebar → tabs, or sidebar → other components.
 *
 * This store follows Phase 1 of the STORES-MIGRATION.md pattern:
 *   - Lives in `construct-ui/src/shared/stores/`
 *   - Used by 2+ features (sidebar actions, tab bar)
 *   - Initialized once, accessed via direct import
 *
 * The SidebarDataAdapter's lifecycle callbacks (`onChatRenamed`, `onChatDeleted`)
 * update this store after successful mutations. Consumers subscribe to react.
 */
export interface ChatSyncState {
  /**
   * Map of chatId → latest known title.
   * Updated when a chat is renamed via sidebar actions.
   */
  titleByChatId: Record<string, string>;

  /**
   * Set of chatIds that have been deleted.
   * Consumers can check this to close tabs, remove UI, etc.
   */
  deletedChatIds: Set<string>;

  /**
   * Monotonically increasing version for change detection.
   * Bumped on every mutation.
   */
  version: number;
}

export interface ChatSyncActions {
  /**
   * Record a title change for a chat.
   * Called by the adapter's `onChatRenamed` callback.
   */
  setTitle: (chatId: string, title: string) => void;

  /**
   * Record a chat deletion.
   * Called by the adapter's `onChatDeleted` callback.
   */
  markDeleted: (chatId: string) => void;

  /**
   * Clear a specific chat from the store (e.g. after the tab is closed).
   */
  clearChat: (chatId: string) => void;
}

export type ChatSyncStore = ChatSyncState & ChatSyncActions;

export const useChatSyncStore = create<ChatSyncStore>((set) => ({
  titleByChatId: {},
  deletedChatIds: new Set(),
  version: 0,

  setTitle: (chatId, title) =>
    set((state) => ({
      titleByChatId: { ...state.titleByChatId, [chatId]: title },
      version: state.version + 1,
    })),

  markDeleted: (chatId) =>
    set((state) => {
      const next = new Set(state.deletedChatIds);
      next.add(chatId);
      return {
        deletedChatIds: next,
        version: state.version + 1,
      };
    }),

  clearChat: (chatId) =>
    set((state) => {
      const { [chatId]: _, ...rest } = state.titleByChatId;
      const next = new Set(state.deletedChatIds);
      next.delete(chatId);
      return {
        titleByChatId: rest,
        deletedChatIds: next,
        version: state.version + 1,
      };
    }),
}));
