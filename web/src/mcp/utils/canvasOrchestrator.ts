/**
 * canvasOrchestrator — ORCHESTRATOR LAYER
 *
 * Receives `McpCanvasPayload` objects (from the stream handler or dev console) and
 * writes them directly into `useCanvasTabStore`, which `FullScreenMarkdownPreview`
 * reads to render the active MCP component inside the preview content area.
 */

import type { McpCanvasPayload, TabMode } from "../types/canvasTypes";
import { useCanvasTabStore } from "../../stores/useCanvasTabStore";
import { resolveCanvasComponent } from "./mcpComponentRegistry";

const TAB_MODE_HEURISTICS: Partial<Record<string, TabMode>> = {
  dashboard: "reuse",
  "ask-ai": "reuse",
};

function resolveTabMode(
  uiKind: string,
  explicit: TabMode | undefined,
): TabMode {
  if (explicit && explicit !== "auto") return explicit;
  return TAB_MODE_HEURISTICS[uiKind] ?? "new";
}

function generateTabTitle(uiKind: string): string {
  return uiKind
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}

export function handleCanvasPayload(
  chatSessionId: string,
  payload: McpCanvasPayload,
): void {
  const { uiKind, id, title, tabMode, data, stepKey } = payload;
  const effectiveMode = resolveTabMode(uiKind, tabMode);
  const tabId =
    id ??
    (effectiveMode === "reuse"
      ? `mcp-canvas-${uiKind}`
      : `mcp-canvas-${uiKind}-${Date.now()}`);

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
  if (effectiveMode === "reuse") {
    store.openOrUpdateTab(chatSessionId, tab);
  } else {
    store.openNewTab(chatSessionId, tab);
  }

  window.dispatchEvent(
    new CustomEvent("open-canvas-mcp-tab", {
      detail: {
        chatSessionId,
        tabId,
        title: tab.title,
      },
    }),
  );
}
