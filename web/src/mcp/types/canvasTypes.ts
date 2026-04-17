/**
 * Canvas Tab System — core type definitions
 *
 * LAYER RESPONSIBILITIES
 * ──────────────────────
 *   classifier  (mcpUiKindClassifier)  → WHERE   (chat | canvas)
 *   orchestrator (useCanvasOrchestrator) → HOW    (new tab | reuse tab)
 *   store        (useCanvasTabStore)     → STATE  (tabs[], activeTabId)
 *   component    (CanvasMcpPanel)        → UI     (tab bar + dynamic content)
 */

import type { ComponentType } from 'react';

// ---------------------------------------------------------------------------
// MCP Payload (incoming from stream)
// ---------------------------------------------------------------------------

/**
 * Controls whether the orchestrator opens a brand-new tab or
 * reuses / updates an existing one when a payload arrives.
 *
 *  'new'   – always open a fresh tab
 *  'reuse' – always find an existing tab by `uiKind` or `id` and update it
 *  'auto'  – let the orchestrator decide using built-in heuristics
 */
export type TabMode = 'new' | 'reuse' | 'auto';

/**
 * Shape of an MCP UI payload after it has been routed to the canvas.
 * This is a canvas-side view of an MCP_UI SSE event.
 */
export interface McpCanvasPayload {
  /**
   * The component kind (e.g. 'dashboard', 'table', 'chart').
   * Drives which React component is rendered.
   */
  uiKind: string;

  /**
   * Optional stable id from the server side.
   * When two payloads share the same `id`, the second updates the first tab
   * in-place (streaming-safe deduplication).
   */
  id?: string;

  /** Human-readable tab title. Auto-generated from `uiKind` when absent. */
  title?: string;

  /**
   * Override the orchestrator's automatic tab-open/reuse decision.
   * When omitted, the orchestrator applies its built-in heuristics.
   */
  tabMode?: TabMode;

  /**
   * Step key (e.g. 'step-2') identifying which journey step generated this canvas
   * component. Used by FullScreenMarkdownPreview to show the component only when
   * the matching step is selected in the sidebar.
   */
  stepKey?: string;

  /** Arbitrary component data – passed directly as props to the target component. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}

// ---------------------------------------------------------------------------
// Canvas Tab (runtime state entry)
// ---------------------------------------------------------------------------

/**
 * A single tab in the canvas tab bar.
 * Stored in `useCanvasTabStore` and rendered by `CanvasMcpPanel`.
 */
export interface CanvasTab {
  /** Stable, unique id for this tab. */
  id: string;

  /** Label shown in the tab header. */
  title: string;

  /**
   * The React component that renders this tab's content.
   * Resolved by `mcpComponentRegistry` at the time the tab is opened.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: ComponentType<any>;

  /**
   * Arbitrary data forwarded to `component` as props via React context /
   * injected Injector pattern (see CanvasMcpPanel).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;

  /** True when this is the currently focused tab. */
  active: boolean;

  /** Original uiKind – kept so the orchestrator can reuse by kind. */
  uiKind: string;

  /**
   * Step key (e.g. 'step-2') this tab belongs to. Set by the orchestrator when
   * the canvas payload carries a stepKey. Used by FullScreenMarkdownPreview to
   * filter the displayed component by the currently selected step.
   */
  stepKey?: string;

  /** ISO timestamp when the tab was last created or updated. */
  updatedAt: number;
}
