import React from 'react';

import type { ChatMessage } from '../../chatTypes';
import type { McpRenderSlotProps } from '../../types';

interface McpMessageProps {
  message: ChatMessage;
  renderMcp?: (message: ChatMessage, props: McpRenderSlotProps) => React.ReactNode;
  slotProps: McpRenderSlotProps;
}

/**
 * Shell for MCP_UI messages.
 * Delegates actual rendering to the `renderMcp` slot injected by the consumer.
 * Falls back to a plain content display if no slot is provided.
 */
export const McpMessage: React.FC<McpMessageProps> = ({ message, renderMcp, slotProps }) => {
  if (renderMcp) {
    return (
      <div className="chat-message chat-message--mcp">
        {renderMcp(message, slotProps)}
      </div>
    );
  }

  // Fallback: render raw content if no MCP renderer is injected
  return (
    <div className="chat-message chat-message--mcp chat-message--mcp-fallback">
      <p className="chat-message__text">{message.content}</p>
    </div>
  );
};
