/**
 * useCanvasTabStore — Zustand store for the canvas tab system.
 *
 * STATE LAYER — owns what tabs exist, which is active, and per-session isolation.
 *
 * Design rules:
 *  - Tabs are keyed by chatSessionId so different sessions don't share state.
 *  - Max 10 tabs per session (oldest non-active tab evicted when limit reached).
 *  - `openOrUpdateTab` is streaming-safe: same id → in-place replace.
 *  - Pure state mutations only — no routing / render decisions here.
 */

import { create } from 'zustand';

import type { CanvasTab } from '../mcp/types/canvasTypes';

const MAX_TABS_PER_SESSION = 10;

// ---------------------------------------------------------------------------
// Store shape
// ---------------------------------------------------------------------------

interface CanvasTabState {
  /** All tab lists, keyed by chatSessionId. */
  tabsByChatId: Record<string, CanvasTab[]>;

  /** Currently active tab id per chatSession. */
  activeTabIdByChatId: Record<string, string | null>;

  // ── Mutations ─────────────────────────────────────────────────────────────

  /**
   * Append a brand-new tab (always creates, even if an identical uiKind exists).
   * Activates the new tab automatically.
   * Evicts the oldest non-active tab when MAX_TABS_PER_SESSION is reached.
   */
  openNewTab: (chatSessionId: string, tab: CanvasTab) => void;

  /**
   * Update an existing tab that matches `tab.id`, or open a new one if none matches.
   * The first tab whose `id` equals `tab.id` is replaced in-place.
   * Active tab is set to the upserted tab. Streaming-safe.
   */
  openOrUpdateTab: (chatSessionId: string, tab: CanvasTab) => void;

  /**
   * Activate a tab by id for a given session.
   * No-op when the tab does not exist.
   */
  activateTab: (chatSessionId: string, tabId: string) => void;

  /**
   * Remove a tab by id. If it was active, the nearest remaining tab is activated.
   */
  closeTab: (chatSessionId: string, tabId: string) => void;

  /** Remove all tabs for a session (e.g. when the session is closed). */
  clearTabs: (chatSessionId: string) => void;

  // ── Selectors (return current snapshot) ───────────────────────────────────

  getTabs: (chatSessionId: string) => CanvasTab[];
  getActiveTabId: (chatSessionId: string) => string | null;
  getActiveTab: (chatSessionId: string) => CanvasTab | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function evictOldestNonActive(tabs: CanvasTab[], activeId: string | null): CanvasTab[] {
  if (tabs.length < MAX_TABS_PER_SESSION) return tabs;
  // Find the oldest non-active tab (lowest updatedAt that isn't active)
  let oldestIdx = -1;
  let oldestAt = Infinity;
  tabs.forEach((t, i) => {
    if (t.id !== activeId && t.updatedAt < oldestAt) {
      oldestAt = t.updatedAt;
      oldestIdx = i;
    }
  });
  if (oldestIdx === -1) return tabs; // All tabs are active (shouldn't happen)
  return tabs.filter((_, i) => i !== oldestIdx);
}

function pickNearestTabId(tabs: CanvasTab[], closedId: string): string | null {
  if (tabs.length === 0) return null;
  const idx = tabs.findIndex((t) => t.id === closedId);
  if (idx === -1) return tabs[tabs.length - 1].id;
  // Prefer tab to the right, fall back to left
  const candidate = tabs[idx + 1] ?? tabs[idx - 1];
  return candidate?.id ?? null;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export const useCanvasTabStore = create<CanvasTabState>((set, get) => ({
  tabsByChatId: {},
  activeTabIdByChatId: {},

  // ── openNewTab ─────────────────────────────────────────────────────────────
  openNewTab: (chatSessionId, tab) => {
    set((state) => {
      const existing = state.tabsByChatId[chatSessionId] ?? [];
      const activeId = state.activeTabIdByChatId[chatSessionId] ?? null;

      // Evict oldest non-active if at limit
      const evicted = evictOldestNonActive(existing, activeId);

      // Mark all as inactive, then add new active tab
      const updated = evicted.map((t) => ({ ...t, active: false }));
      updated.push({ ...tab, active: true });

      return {
        tabsByChatId: { ...state.tabsByChatId, [chatSessionId]: updated },
        activeTabIdByChatId: { ...state.activeTabIdByChatId, [chatSessionId]: tab.id },
      };
    });
  },

  // ── openOrUpdateTab ────────────────────────────────────────────────────────
  openOrUpdateTab: (chatSessionId, tab) => {
    set((state) => {
      const existing = state.tabsByChatId[chatSessionId] ?? [];
      const matchIndex = existing.findIndex((t) => t.id === tab.id);

      let updated: CanvasTab[];

      if (matchIndex !== -1) {
        // Update in-place (streaming-safe)
        updated = existing.map((t, i) =>
          i === matchIndex
            ? { ...tab, active: true, updatedAt: Date.now() }
            : { ...t, active: false }
        );
      } else {
        // No match → same as openNewTab with eviction
        const activeId = state.activeTabIdByChatId[chatSessionId] ?? null;
        const evicted = evictOldestNonActive(existing, activeId);
        updated = evicted.map((t) => ({ ...t, active: false }));
        updated.push({ ...tab, active: true });
      }

      return {
        tabsByChatId: { ...state.tabsByChatId, [chatSessionId]: updated },
        activeTabIdByChatId: { ...state.activeTabIdByChatId, [chatSessionId]: tab.id },
      };
    });
  },

  // ── activateTab ────────────────────────────────────────────────────────────
  activateTab: (chatSessionId, tabId) => {
    set((state) => {
      const existing = state.tabsByChatId[chatSessionId] ?? [];
      if (!existing.some((t) => t.id === tabId)) return state;

      const updated = existing.map((t) => ({ ...t, active: t.id === tabId }));
      return {
        tabsByChatId: { ...state.tabsByChatId, [chatSessionId]: updated },
        activeTabIdByChatId: { ...state.activeTabIdByChatId, [chatSessionId]: tabId },
      };
    });
  },

  // ── closeTab ───────────────────────────────────────────────────────────────
  closeTab: (chatSessionId, tabId) => {
    set((state) => {
      const existing = state.tabsByChatId[chatSessionId] ?? [];
      const activeId = state.activeTabIdByChatId[chatSessionId] ?? null;

      // Find next active before removing
      const nextActiveId =
        activeId === tabId ? pickNearestTabId(existing, tabId) : activeId;

      const remaining = existing.filter((t) => t.id !== tabId);
      const resolvedActiveId =
        remaining.length === 0
          ? null
          : remaining.some((t) => t.id === nextActiveId)
            ? nextActiveId
            : remaining[remaining.length - 1].id;

      const updated = remaining.map((t) => ({ ...t, active: t.id === resolvedActiveId }));

      return {
        tabsByChatId: { ...state.tabsByChatId, [chatSessionId]: updated },
        activeTabIdByChatId: {
          ...state.activeTabIdByChatId,
          [chatSessionId]: resolvedActiveId,
        },
      };
    });
  },

  // ── clearTabs ──────────────────────────────────────────────────────────────
  clearTabs: (chatSessionId) => {
    set((state) => {
      const tabs = { ...state.tabsByChatId };
      const active = { ...state.activeTabIdByChatId };
      delete tabs[chatSessionId];
      delete active[chatSessionId];
      return { tabsByChatId: tabs, activeTabIdByChatId: active };
    });
  },

  // ── Selectors ──────────────────────────────────────────────────────────────
  getTabs: (chatSessionId) => get().tabsByChatId[chatSessionId] ?? [],

  getActiveTabId: (chatSessionId) => get().activeTabIdByChatId[chatSessionId] ?? null,

  getActiveTab: (chatSessionId) => {
    const tabs = get().tabsByChatId[chatSessionId] ?? [];
    const activeId = get().activeTabIdByChatId[chatSessionId];
    return tabs.find((t) => t.id === activeId) ?? null;
  },
}));
