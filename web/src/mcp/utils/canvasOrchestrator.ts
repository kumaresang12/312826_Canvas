/**
 * canvasOrchestrator — ORCHESTRATOR LAYER
 *
 * Receives `McpCanvasPayload` objects (from the stream handler or dev console) and
 * dispatches `open-mcp-canvas` window events that Canvas.tsx handles to open or
 * reuse the correct doc tab.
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
 * Dispatches an `open-mcp-canvas` window event that Canvas.tsx handles.
 * Safe to call from any non-React context (SSE handlers, console triggers, etc.).
 */
export function handleCanvasPayload(
  _chatSessionId: string,
  payload: McpCanvasPayload
): void {
  const { uiKind, id, title, tabMode, data } = payload;
  const effectiveMode = resolveTabMode(uiKind, tabMode);
  const tabId = id ?? (effectiveMode === 'reuse' ? `mcp-canvas-${uiKind}` : `mcp-canvas-${uiKind}-${Date.now()}`);

  window.dispatchEvent(
    new CustomEvent('open-mcp-canvas', {
      detail: {
        tabId,
        uiKind,
        data,
        title: title ?? generateTabTitle(uiKind),
        tabMode: effectiveMode,
      },
    })
  );
}
