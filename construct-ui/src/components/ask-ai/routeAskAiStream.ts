import { ASK_AI_MEDIA_KINDS, ASK_AI_WRAPPER_KINDS } from "./askAiKinds";

/**
 * Ask AI stream surface router.
 *
 * Owns chat-vs-canvas for Ask AI only. Journey/AMS MCP still uses
 * `mcpUiKindClassifier` in web — call this first; if it returns `not-ask-ai`,
 * fall through to that classifier.
 *
 * Order: SSE type → placement (non–Ask AI) → uiKind (Ask AI wrappers + media).
 */

export type AskAiSurface = "chat" | "canvas" | "not-ask-ai";

export type AskAiStreamInput = {
  type?: string;
  placement?: string;
  content?: string;
};

/** uiKinds Ask AI paints on the canvas surface. */
export const ASK_AI_CANVAS_UI_KINDS = new Set<string>([
  ...ASK_AI_WRAPPER_KINDS,
  ...ASK_AI_MEDIA_KINDS,
]);

/**
 * Decide whether an SSE chunk is Ask AI chat, Ask AI canvas, or not Ask AI.
 */
export function routeAskAiSurface(message: AskAiStreamInput): AskAiSurface {
  const type = message.type;

  // Ask-mode prose / links always land in chat.
  if (
    type === "content" ||
    type === "link" ||
    type === "button" ||
    type === "inputForm"
  )
    return "chat";
  if (type && type !== "mcp-ui") return "not-ask-ai";

  // Explicit journey / AMS placements are not Ask AI's concern.
  if (message.placement === "canvas" || message.placement === "chat") {
    return "not-ask-ai";
  }

  const raw = message.content?.trim();
  if (!raw) return "not-ask-ai";

  try {
    const parsed = JSON.parse(raw) as { uiKind?: string };
    const kind = parsed.uiKind;
    if (kind && ASK_AI_CANVAS_UI_KINDS.has(kind)) return "canvas";
    return "not-ask-ai";
  } catch {
    return "not-ask-ai";
  }
}

/** True when uiKind is an Ask AI canvas frame. */
export function isAskAiCanvasKind(uiKind: string | undefined): boolean {
  return !!uiKind && ASK_AI_CANVAS_UI_KINDS.has(uiKind);
}
