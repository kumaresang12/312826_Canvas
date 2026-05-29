import React, { useCallback } from "react";

interface ActionItem {
  label: string;
  prompt?: string;
  value?: string;
}

interface QuickActionsData {
  items?: ActionItem[];
}

interface HitlMeta {
  request_id?: string | null;
  workflow_id?: string | null;
  step_id?: string | null;
  step_name?: string | null;
  tool_name?: string | null;
  scenario?: string | null;
  input_type?: string | null;
}

export interface McpQuickActionsPayload {
  title?: string;
  data?: QuickActionsData;
  /** Present when the BFF emitted this quickActions in response to a HITL_request. */
  _hitl?: HitlMeta;
  /** Name of the missing_param field to submit under provided_inputs. */
  hitl_field_name?: string;
  [key: string]: unknown;
}

/**
 * Click semantics depend on whether the parent payload carries `_hitl`:
 *   - HITL-correlated → dispatch `mcp-hitl-submit` with `{provided_inputs, hitl}`.
 *     ChatPanel listens and posts to /v1/hitl/response.
 *   - Plain suggestions → dispatch `send-user-prompt` so ChatPanel submits it
 *     as the next user message.
 */
export const McpQuickActions: React.FC<{ payload: McpQuickActionsPayload }> = ({
  payload,
}) => {
  const items = Array.isArray(payload?.data?.items) ? payload!.data!.items! : [];
  const hitl = payload?._hitl;
  const hitlFieldName =
    typeof payload?.hitl_field_name === "string" ? payload.hitl_field_name : null;
  const isHitl = Boolean(hitl?.request_id && hitlFieldName);

  const handleClick = useCallback(
    (item: ActionItem) => {
      if (isHitl && hitl && hitlFieldName) {
        const value = (item.value ?? item.prompt ?? item.label).trim();
        if (!value) return;
        window.dispatchEvent(
          new CustomEvent("mcp-hitl-submit", {
            detail: {
              source: "mcp_quick_actions",
              hitl_field_name: hitlFieldName,
              provided_inputs: { [hitlFieldName]: value },
              hitl,
            },
          }),
        );
        return;
      }
      const prompt = (item.prompt && item.prompt.trim()) || item.label;
      if (!prompt) return;
      window.dispatchEvent(
        new CustomEvent("send-user-prompt", { detail: { prompt } }),
      );
    },
    [hitl, hitlFieldName, isHitl],
  );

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
