export const ASSISTANT_THINKING_START_EVENT = 'assistant-thinking-start';
export const ASSISTANT_THINKING_STOP_EVENT = 'assistant-thinking-stop';

export interface ChatScopedEventDetail {
  chatSessionId?: string;
}

export const isEventForActiveChat = (
  targetChatSessionId: string | undefined,
  activeChatSessionId: string | undefined
): boolean => {
  if (!targetChatSessionId || !activeChatSessionId) return true;
  return targetChatSessionId === activeChatSessionId;
};

export const emitAssistantThinkingStart = (chatSessionId?: string): void => {
  window.dispatchEvent(
    new CustomEvent<ChatScopedEventDetail>(ASSISTANT_THINKING_START_EVENT, {
      detail: { chatSessionId },
    })
  );
};

export const emitAssistantThinkingStop = (chatSessionId?: string): void => {
  window.dispatchEvent(
    new CustomEvent<ChatScopedEventDetail>(ASSISTANT_THINKING_STOP_EVENT, {
      detail: { chatSessionId },
    })
  );
};
