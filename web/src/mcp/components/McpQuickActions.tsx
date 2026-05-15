import React, { useCallback } from "react";

interface ActionItem {
  label: string;
  prompt?: string;
}

interface QuickActionsData {
  items?: ActionItem[];
}

export interface McpQuickActionsPayload {
  title?: string;
  data?: QuickActionsData;
  [key: string]: unknown;
}

/**
 * List of suggested user prompts. Click dispatches a `send-user-prompt`
 * window event with the chosen prompt (or label as fallback). ChatPanel
 * listens for this event and submits it as the next user message.
 */
export const McpQuickActions: React.FC<{ payload: McpQuickActionsPayload }> = ({
  payload,
}) => {
  const items = Array.isArray(payload?.data?.items) ? payload!.data!.items! : [];

  const handleClick = useCallback((item: ActionItem) => {
    const prompt = (item.prompt && item.prompt.trim()) || item.label;
    if (!prompt) return;
    window.dispatchEvent(
      new CustomEvent("send-user-prompt", { detail: { prompt } }),
    );
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {payload.title && <div className="text-sm font-medium">{payload.title}</div>}
      {items.map((item, idx) => (
        <button
          key={`${item.label}-${idx}`}
          type="button"
          onClick={() => handleClick(item)}
          className="flex w-full items-center justify-between rounded border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--color-bg-hover)]"
        >
          <span>{item.label}</span>
          <span aria-hidden="true" className="text-[var(--color-text-secondary)]">{"›"}</span>
        </button>
      ))}
    </div>
  );
};

export default McpQuickActions;
