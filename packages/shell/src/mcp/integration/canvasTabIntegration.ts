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
 */

export {};
