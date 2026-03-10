/**
 * Utilities for posting a custom message to the conversation (custom API + show as user message, no stream).
 * Use when you cannot use the usePostCustomMessage() hook (e.g. outside React tree or in callbacks).
 *
 * Dispatch this event; the listener in AppShell will call POST .../custom (body: { message }) and add the message to chat.
 */

export const CUSTOM_MESSAGE_EVENT_NAME = 'post-custom-chat-message';

export interface CustomMessageEventDetail {
  message: string;
}

/**
 * Emit a custom message to be posted to the conversation.
 * The message will be sent to GET /v1/chat-sessions/{id}/custom and added as a user message in chat (no stream).
 * Use this when you don't have access to usePostCustomMessage() (e.g. from a non-React callback).
 */
export function emitCustomChatMessage(message: string): void {
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (!trimmed) return;
  window.dispatchEvent(
    new CustomEvent(CUSTOM_MESSAGE_EVENT_NAME, { detail: { message: trimmed } })
  );
}
