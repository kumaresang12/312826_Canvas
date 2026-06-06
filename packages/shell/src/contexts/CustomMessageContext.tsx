import React, { createContext, useContext, useMemo, type ReactNode } from 'react';

/**
 * Context for posting a custom message to the conversation via the custom API
 * (POST /v1/chat-sessions/{id}/custom) and adding it as a user message in the chat
 * without calling the stream API.
 *
 * Use this for save buttons (e.g. agent assignment) or any flow where you want
 * to add a message to history and show it in the chat without triggering streaming.
 *
 * Options.addToChat: when false, only the API is called (message stored on backend);
 * the message is not added to the chat UI. Use for agent assignment where the grey bubble is shown instead.
 */
export interface PostCustomMessageOptions {
  /** When false, only call the API; do not add the message to the chat UI. Default true. */
  addToChat?: boolean;
}

export type PostCustomMessageFn = (
  message: string,
  options?: PostCustomMessageOptions
) => Promise<void>;

const CustomMessageContext = createContext<PostCustomMessageFn | null>(null);

export interface CustomMessageProviderProps {
  children: ReactNode;
  /** Implementation: call custom API then add user message to chat (no stream). */
  postCustomMessage: PostCustomMessageFn;
}

export function CustomMessageProvider({ children, postCustomMessage }: CustomMessageProviderProps) {
  const value = useMemo(() => postCustomMessage, [postCustomMessage]);
  return (
    <CustomMessageContext.Provider value={value}>{children}</CustomMessageContext.Provider>
  );
}

/**
 * Returns the generic method to post a custom message to the conversation.
 * - Calls POST /v1/chat-sessions/{chat_id}/custom with the message
 * - Optionally adds the message to the chat as a user message (no stream API). Pass { addToChat: false } to only call the API.
 *
 * Use from any save button or component that needs to send a message without streaming.
 * @throws if used outside CustomMessageProvider
 */
export function usePostCustomMessage(): PostCustomMessageFn {
  const fn = useContext(CustomMessageContext);
  if (fn == null) {
    throw new Error('usePostCustomMessage must be used within CustomMessageProvider');
  }
  return fn;
}
