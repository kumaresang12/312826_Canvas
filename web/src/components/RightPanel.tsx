import React from "react";
import { useRightPanel } from "../stores/rightPanelStore";
import { usePostCustomMessage } from "../contexts/CustomMessageContext";

// All logic has been promoted to construct-ui/packages/component/chat/Chat.
// RightPanel is now a thin delegate that forwards its props to Chat.
import Chat from "../../../construct-ui/packages/component/chat/Chat";
import type { ChatPanelProps } from "../../../construct-ui/packages/component/chat/Chat";

// Re-export the canonical props type so callers don't need to update their imports.
export type RightPanelProps = Omit<ChatPanelProps, "contentType" | "contentProps">;

/**
 * Right Panel — delegates to the promoted Chat container in construct-ui.
 * Reads contentType/contentProps from the web Zustand store and injects them
 * so Chat.tsx stays store-agnostic.
 */
const RightPanel: React.FC<RightPanelProps> = ({ chatProps, ...rest }) => {
  const { contentType, contentProps } = useRightPanel();
  // Bridge the web-scoped CustomMessageProvider into the construct-ui Chat component
  // so that McpRenderer (running in construct-ui's module context) receives the function.
  const postCustomMessage = usePostCustomMessage();
  return (
    <Chat
      contentType={contentType}
      contentProps={contentProps}
      chatProps={chatProps ? { ...chatProps, postCustomMessage } : undefined}
      {...rest}
    />
  );
};

export default RightPanel;
