/**
 * Utilities for posting a custom message to the conversation (custom API + optionally show as user message, no stream).
 * Use when you cannot use the usePostCustomMessage() hook (e.g. outside React tree or in callbacks).
 *
 * Dispatch this event; the listener in AppShell will call POST /v1/chat-sessions/{chat_id}/custom (body: { message })
 * and optionally add the message to the chat UI depending on the event detail's addToChat flag.
 */

export const CUSTOM_MESSAGE_EVENT_NAME = 'post-custom-chat-message';

export interface CustomMessageEventDetail {
  message: string;
  /**
   * When false, only the API is called (message stored on backend); the message is not added to the chat UI.
   * If omitted, the listener uses its default (typically add to chat).
   */
  addToChat?: boolean;
}

/**
 * Emit a custom message to be posted to the conversation.
 * The message will be sent via POST /v1/chat-sessions/{chat_id}/custom (body: { message }) and optionally
 * added as a user message in chat (no stream).
 * Use this when you don't have access to usePostCustomMessage() (e.g. from a non-React callback).
 *
 * @param message   The message text to post.
 * @param options   Optional. addToChat: when false, only the API is called; when omitted, listener default applies.
 */
export function emitCustomChatMessage(
  message: string,
  options?: { addToChat?: boolean }
): void {
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (!trimmed) return;
  const detail: CustomMessageEventDetail = { message: trimmed };
  if (options?.addToChat !== undefined) {
    detail.addToChat = options.addToChat;
  }
  window.dispatchEvent(new CustomEvent(CUSTOM_MESSAGE_EVENT_NAME, { detail }));
}
