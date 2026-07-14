import { useCanvasSessionStore } from "../stores/canvasSessionStore";
import { useCanvasRuntimeStore } from "../stores/useCanvasRuntimeStore";
import { useTabUiStore } from "../stores/useTabUiStore";

/** Normalize a chat model selection; mirrors POST /v1/chat-sessions/{id}/stream. */
export function resolveChatModel(model?: string | null): string {
  return typeof model === "string" && model.trim() ? model.trim() : "auto";
}

/**
 * Resolve the model for a chat-scoped API request.
 * Prefers an explicit override, then the tab's selected model, then "auto".
 */
export function resolveChatModelForSession(
  chatSessionId?: string | null,
  explicitModel?: string | null,
): string {
  if (explicitModel !== undefined && explicitModel !== null) {
    return resolveChatModel(explicitModel);
  }

  const candidateChatIds = [
    chatSessionId?.trim() || null,
    useCanvasSessionStore.getState().chatId,
    useCanvasRuntimeStore.getState().activeChatId,
  ].filter((id): id is string => Boolean(id));

  for (const chatId of candidateChatIds) {
    const storedModel = useTabUiStore.getState().getSelectedModel(chatId);
    if (storedModel) {
      return resolveChatModel(storedModel);
    }
  }

  return "auto";
}
