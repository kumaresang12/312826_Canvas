/**
 * Canvas Tab System — Integration Reference
 *
 * This file is a living integration guide showing how every layer connects.
 * It is NOT imported by any production code — it exists purely as documentation.
 *
 * ──────────────────────────────────────────────────────────────────────────────
 * LAYER MAP
 * ──────────────────────────────────────────────────────────────────────────────
 *
 *  ┌─────────────────────────────────────────────────────────────────────────┐
 *  │  SSE stream  (useSession.ts → handleSSEMessage)                         │
 *  │    │                                                                    │
 *  │    ▼  classifyMcpUiKind(uiKind) === 'canvas' ?                         │
 *  │                                                                         │
 *  │  CLASSIFIER  (mcpUiKindClassifier.ts)                                   │
 *  │    classifyMcpUiKind(uiKind) → 'chat' | 'canvas'                       │
 *  │    isCanvasUiKind(uiKind)    → boolean                                  │
 *  │    │                                                                    │
 *  │    ▼  if 'canvas'                                                       │
 *  │                                                                         │
 *  │  ORCHESTRATOR  (canvasOrchestrator.ts)                                  │
 *  │    handleCanvasPayload(chatSessionId, McpCanvasPayload)                 │
 *  │    • resolves tabMode via TAB_MODE_HEURISTICS or payload.tabMode        │
 *  │    • streaming-safe dedup: same id → openOrUpdateTab                   │
 *  │    • builds CanvasTab (resolves component from registry)                │
 *  │    │                                                                    │
 *  │    ▼                                                                    │
 *  │                                                                         │
 *  │  STATE  (useCanvasTabStore.ts)                                          │
 *  │    openNewTab  / openOrUpdateTab  / activateTab  / closeTab             │
 *  │    max 10 tabs per session, oldest non-active evicted                   │
 *  │    │                                                                    │
 *  │    ▼                                                                    │
 *  │                                                                         │
 *  │  COMPONENT  (CanvasMcpPanel.tsx)                                        │
 *  │    reads useCanvasTabStore → renders tab bar + dynamic content          │
 *  │    uses tab.component (resolved by registry) with tab.data as props     │
 *  └─────────────────────────────────────────────────────────────────────────┘
 *
 * ──────────────────────────────────────────────────────────────────────────────
 * ADDING A NEW CANVAS COMPONENT (zero rework)
 * ──────────────────────────────────────────────────────────────────────────────
 *
 * 1. Create your React component, e.g.:
 *
 *    // src/mcp/components/McpChart.tsx
 *    import React from 'react';
 *    export const McpChart: React.FC<{ uiKind: string; data: unknown }> = ({ data }) => (
 *      <div>...render chart from data...</div>
 *    );
 *
 * 2. Register it in mcpComponentRegistry.tsx:
 *
 *    import { McpChart } from '../components/McpChart';
 *
 *    export const COMPONENT_REGISTRY = {
 *      ...existing,
 *      chart: McpChart,               // ← add this line
 *    };
 *
 * 3. Done. The classifier, orchestrator, store and tab UI need no changes.
 *    If you also want to control whether the server sends a new tab or reuses
 *    one, add a heuristic to canvasOrchestrator.ts → TAB_MODE_HEURISTICS.
 *
 * ──────────────────────────────────────────────────────────────────────────────
 * WIRING: useSession.ts (already done)
 * ──────────────────────────────────────────────────────────────────────────────
 *
 *   import { handleCanvasPayload } from '../mcp/utils/canvasOrchestrator';
 *   import { classifyMcpUiKind } from '../mcp/utils/mcpUiKindClassifier';
 *
 *   // inside handleSSEMessage for type === 'mcp-ui':
 *   const uiKind = parsed?.uiKind;
 *   const renderTarget = classifyMcpUiKind(uiKind);
 *
 *   if (renderTarget === 'canvas' && session) {
 *     handleCanvasPayload(session.sessionId, {
 *       uiKind,
 *       id: messageId,            // server-side id for streaming dedup
 *       title: parsed?.title,     // optional tab title
 *       data: parsed?.data ?? {}, // forwarded as props to the component
 *     });
 *   } else {
 *     // render in chat panel (McpRenderer handles this)
 *   }
 *
 * ──────────────────────────────────────────────────────────────────────────────
 * CONTROLLING TAB MODE FROM THE SERVER
 * ──────────────────────────────────────────────────────────────────────────────
 *
 * The server can include `tabMode` in the MCP payload to override auto behaviour:
 *
 *   {
 *     "uiKind": "chart",
 *     "tabMode": "reuse",   // "new" | "reuse" | "auto"
 *     "id": "chart-kpi-1",
 *     "title": "KPI Trend",
 *     "data": { ... }
 *   }
 *
 * ──────────────────────────────────────────────────────────────────────────────
 * DASHBOARD AS SINGLETON (reuse mode)
 * ──────────────────────────────────────────────────────────────────────────────
 *
 * The dashboard uiKind is configured as 'reuse' in TAB_MODE_HEURISTICS.
 * When `tabMode` is not provided, the orchestrator will:
 *   - Open a "Dashboard" tab on the first dashboard payload
 *   - Update that same tab in-place for subsequent payloads (streaming updates)
 * This ensures only ever one dashboard tab exists per chat session.
 *
 * To make dashboard always open a new tab (e.g. for compare), send:
 *   { "uiKind": "dashboard", "tabMode": "new", "id": "unique-id", ... }
 */

export {};
