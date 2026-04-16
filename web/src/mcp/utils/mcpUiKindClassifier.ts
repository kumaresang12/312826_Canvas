/**
 * MCP UI Kind Classifier
 *
 * Determines whether an MCP UI component should render inside the chat interface
 * (small/interactive components) or in the canvas area (large/data-heavy components).
 *
 * Chat components: button, inputForm, text, multiselect, dropdown, checkbox, card,
 *   checkboxAccordion — lightweight, conversational, user-input forms
 *
 * Canvas components: table, dashboard, graph, diagram, chart, metricsTable, tabcomponent,
 *   carousel, bpmn, valueDriversFlow — data-rich, visualization-heavy, need more screen real estate
 */

export type McpRenderTarget = "chat" | "canvas";

/**
 * uiKind values that should render inside the chat panel.
 * These are small, interactive or conversational components.
 */
const CHAT_UI_KINDS = new Set<string>([
  "button",
  "inputForm",
  "text",
  "multiselect",
  "dropdown",
  "checkbox",
  "checkboxAccordion",
  "card",
  "form",
  "select",
  "radio",
]);

/**
 * uiKind values that should render in the canvas area.
 * These are large, data-heavy or visualization components.
 */
const CANVAS_UI_KINDS = new Set<string>([
  "table",
  "dashboard",
  "graph",
  "diagram",
  "chart",
  "metricsTable",
  "tabcomponent",
  "carousel",
  "valueDriversFlow",
  "heatmap",
  "timeline",
  "kanban",
  "treemap",
  "sankey",
  "flowchart",
  "matrix",
  "scoreboard",
  "focus-area",
  "bpmn",
]);

/**
 * Classifies an MCP uiKind as either a small chat component or a large canvas component.
 *
 * - Known small uiKinds → 'chat'
 * - Known large uiKinds → 'canvas'
 * - Unknown uiKinds → 'chat' (safe default: render in chat rather than silently drop)
 *
 * @param uiKind - The uiKind field from the MCP UI payload
 * @returns 'chat' | 'canvas'
 */
export function classifyMcpUiKind(uiKind: string | undefined): McpRenderTarget {
  if (!uiKind) return "chat";
  if (CANVAS_UI_KINDS.has(uiKind)) return "canvas";
  // Explicit chat list checked second so new canvas additions take priority
  if (CHAT_UI_KINDS.has(uiKind)) return "chat";
  // Unknown kinds default to chat (fail-safe: always visible rather than silently hidden)
  return "chat";
}

/** Returns true when the given uiKind should be rendered in the canvas area, not chat. */
export function isCanvasUiKind(uiKind: string | undefined): boolean {
  return classifyMcpUiKind(uiKind) === "canvas";
}
