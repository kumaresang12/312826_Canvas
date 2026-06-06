import { create } from "zustand";

import type { CanvasTab } from "../mcp/types/canvasTypes";

const MAX_TABS_PER_CHAT = 10;

type CanvasTabStoreState = {
  tabsByChatId: Record<string, CanvasTab[]>;
  openNewTab: (chatSessionId: string, tab: CanvasTab) => void;
  openOrUpdateTab: (chatSessionId: string, tab: CanvasTab) => void;
  activateTab: (chatSessionId: string, tabId: string) => void;
  closeTab: (chatSessionId: string, tabId: string) => void;
  deactivateAllTabs: (chatSessionId: string) => void;
};

function activateOnly(tabs: CanvasTab[], tabId: string): CanvasTab[] {
  return tabs.map((t) => ({ ...t, active: t.id === tabId }));
}

function evictIfNeeded(tabs: CanvasTab[]): CanvasTab[] {
  if (tabs.length <= MAX_TABS_PER_CHAT) return tabs;
  const activeTabId = tabs.find((t) => t.active)?.id;
  const candidate = tabs.find((t) => t.id !== activeTabId);
  if (!candidate) return tabs.slice(-MAX_TABS_PER_CHAT);
  return tabs.filter((t) => t.id !== candidate.id);
}

export const useCanvasTabStore = create<CanvasTabStoreState>((set, get) => ({
  tabsByChatId: {},

  openNewTab: (chatSessionId, tab) => {
    const current = get().tabsByChatId[chatSessionId] ?? [];
    const deactivated = current.map((t) => ({ ...t, active: false }));
    const merged = [
      ...deactivated,
      { ...tab, active: true, updatedAt: Date.now() },
    ];
    const next = evictIfNeeded(merged);
    set((state) => ({
      tabsByChatId: {
        ...state.tabsByChatId,
        [chatSessionId]: next,
      },
    }));
  },

  openOrUpdateTab: (chatSessionId, tab) => {
    const current = get().tabsByChatId[chatSessionId] ?? [];
    const idx = current.findIndex((t) => t.id === tab.id);

    if (idx === -1) {
      const deactivated = current.map((t) => ({ ...t, active: false }));
      const merged = [
        ...deactivated,
        { ...tab, active: true, updatedAt: Date.now() },
      ];
      const next = evictIfNeeded(merged);
      set((state) => ({
        tabsByChatId: {
          ...state.tabsByChatId,
          [chatSessionId]: next,
        },
      }));
      return;
    }

    const updated = current.map((t, i) =>
      i === idx
        ? {
            ...t,
            ...tab,
            active: true,
            updatedAt: Date.now(),
          }
        : { ...t, active: false },
    );

    set((state) => ({
      tabsByChatId: {
        ...state.tabsByChatId,
        [chatSessionId]: updated,
      },
    }));
  },

  activateTab: (chatSessionId, tabId) => {
    const current = get().tabsByChatId[chatSessionId] ?? [];
    const updated = activateOnly(current, tabId);
    set((state) => ({
      tabsByChatId: {
        ...state.tabsByChatId,
        [chatSessionId]: updated,
      },
    }));
  },

  closeTab: (chatSessionId, tabId) => {
    const current = get().tabsByChatId[chatSessionId] ?? [];
    const remaining = current.filter((t) => t.id !== tabId);

    if (remaining.length === 0) {
      set((state) => ({
        tabsByChatId: {
          ...state.tabsByChatId,
          [chatSessionId]: [],
        },
      }));
      return;
    }

    if (!remaining.some((t) => t.active)) {
      remaining[remaining.length - 1] = {
        ...remaining[remaining.length - 1],
        active: true,
      };
    }

    set((state) => ({
      tabsByChatId: {
        ...state.tabsByChatId,
        [chatSessionId]: remaining,
      },
    }));
  },

  deactivateAllTabs: (chatSessionId) => {
    const current = get().tabsByChatId[chatSessionId] ?? [];
    if (!current.some((t) => t.active)) return;
    const updated = current.map((t) => ({ ...t, active: false }));
    set((state) => ({
      tabsByChatId: {
        ...state.tabsByChatId,
        [chatSessionId]: updated,
      },
    }));
  },
}));
