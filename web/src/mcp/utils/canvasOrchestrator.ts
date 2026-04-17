/**
 * canvasOrchestrator — ORCHESTRATOR LAYER
 *
 * Receives `McpCanvasPayload` objects (from the stream handler or dev console) and
 * writes them directly into `useCanvasTabStore`, which `FullScreenMarkdownPreview`
 * reads to render the active MCP component inside the preview content area.
 *
 * Decision matrix
 * ───────────────
 *  payload.tabMode = 'new'   → always open a fresh tab
 *  payload.tabMode = 'reuse' → find existing tab for this uiKind, update in-place
 *  payload.tabMode = 'auto'  → built-in heuristics (see TAB_MODE_HEURISTICS)
 *  payload.tabMode = undefined → same as 'auto'
 *
 * Built-in heuristics (tabMode = 'auto' or not provided):
 *   dashboard    → reuse   (singleton per session)
 *   table        → reuse
 *   metricsTable → reuse
 *   <default>    → new
 */

import type { McpCanvasPayload, TabMode } from '../types/canvasTypes';
import { useCanvasTabStore } from '../../stores/useCanvasTabStore';
import { resolveCanvasComponent } from './mcpComponentRegistry';

// ---------------------------------------------------------------------------
// Heuristics
// ---------------------------------------------------------------------------

const TAB_MODE_HEURISTICS: Partial<Record<string, TabMode>> = {
  dashboard: 'reuse',
  table: 'reuse',
  metricsTable: 'reuse',
};

function resolveTabMode(uiKind: string, explicit: TabMode | undefined): TabMode {
  if (explicit && explicit !== 'auto') return explicit;
  return TAB_MODE_HEURISTICS[uiKind] ?? 'new';
}

function generateTabTitle(uiKind: string): string {
  return uiKind.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Main function — works outside React (called from SSE handler)
// ---------------------------------------------------------------------------

/**
 * Writes the canvas payload directly into `useCanvasTabStore` so that
 * `FullScreenMarkdownPreview` renders the MCP component in the preview content area.
 *
 * Safe to call from any non-React context (SSE handlers, console triggers, etc.)
 * because Zustand stores are accessible via `.getState()` outside React.
 */
export function handleCanvasPayload(
  chatSessionId: string,
  payload: McpCanvasPayload
): void {
  const { uiKind, id, title, tabMode, data, stepKey } = payload;
  const effectiveMode = resolveTabMode(uiKind, tabMode);
  const tabId = id ?? (effectiveMode === 'reuse' ? `mcp-canvas-${uiKind}` : `mcp-canvas-${uiKind}-${Date.now()}`);

  const component = resolveCanvasComponent(uiKind);
  const tab = {
    id: tabId,
    title: title ?? generateTabTitle(uiKind),
    component,
    data,
    active: true,
    uiKind,
    stepKey,
    updatedAt: Date.now(),
  };

  const store = useCanvasTabStore.getState();
  if (effectiveMode === 'reuse') {
    store.openOrUpdateTab(chatSessionId, tab);
  } else {
    store.openNewTab(chatSessionId, tab);
  }
}
