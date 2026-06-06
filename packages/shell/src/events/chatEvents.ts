export const ASSISTANT_THINKING_START_EVENT = 'assistant-thinking-start';
export const ASSISTANT_THINKING_STOP_EVENT = 'assistant-thinking-stop';

export interface ChatScopedEventDetail {
  chatSessionId?: string;
  toolName?: string;
}

export const isEventForActiveChat = (
  targetChatSessionId: string | undefined,
  activeChatSessionId: string | undefined
): boolean => {
  if (!targetChatSessionId || !activeChatSessionId) return true;
  return targetChatSessionId === activeChatSessionId;
};

export const emitAssistantThinkingStart = (
  chatSessionId?: string,
  options?: { toolName?: string }
): void => {
  window.dispatchEvent(
    new CustomEvent<ChatScopedEventDetail>(ASSISTANT_THINKING_START_EVENT, {
      detail: { chatSessionId, toolName: options?.toolName },
    })
  );
};

export const emitAssistantThinkingStop = (
  chatSessionId?: string,
  options?: { toolName?: string }
): void => {
  window.dispatchEvent(
    new CustomEvent<ChatScopedEventDetail>(ASSISTANT_THINKING_STOP_EVENT, {
      detail: { chatSessionId, toolName: options?.toolName },
    })
  );
};
