import React, { useCallback, useState } from "react";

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
 *
 * Once a HITL selection is made the component locks: the chosen option is
 * highlighted with a ✓ and all other options are disabled.  `initialValues`
 * (populated from history on page reload via `buildHitlSubmissionMap`) restores
 * the highlight after a refresh.
 */
export const McpQuickActions: React.FC<{
  payload: McpQuickActionsPayload;
  initialValues?: Record<string, unknown>;
}> = ({ payload, initialValues }) => {
  const items = Array.isArray(payload?.data?.items) ? payload!.data!.items! : [];
  const hitl = payload?._hitl;
  const hitlFieldName =
    typeof payload?.hitl_field_name === "string" ? payload.hitl_field_name : null;
  const isHitl = Boolean(hitl?.request_id && hitlFieldName);

  // Local state for immediate highlight on click (within this session).
  const [selectedValue, setSelectedValue] = useState<string | null>(null);

  // Derive the active selection: local state (immediate click) takes priority,
  // then initialValues (replayed from history on page reload).
  const resolvedSelected: string | null = (() => {
    if (selectedValue !== null) return selectedValue;
    if (isHitl && hitlFieldName && initialValues) {
      const v = initialValues[hitlFieldName];
      return typeof v === "string" && v.trim() ? v.trim() : null;
    }
    return null;
  })();

  // Once any selection has been made the whole group is locked.
  const isLocked = resolvedSelected !== null;

  const handleClick = useCallback(
    (item: ActionItem) => {
      if (isLocked) return;
      if (isHitl && hitl && hitlFieldName) {
        const value = (item.value ?? item.prompt ?? item.label).trim();
        if (!value) return;
        setSelectedValue(value);
        window.dispatchEvent(
          new CustomEvent("mcp-hitl-submit", {
            detail: {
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
    [hitl, hitlFieldName, isHitl, isLocked],
  );

  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {payload.title && <div className="text-sm font-medium">{payload.title}</div>}
      {items.map((item, idx) => {
        const itemValue = (item.value ?? item.prompt ?? item.label).trim();
        const isSelected = isLocked && resolvedSelected === itemValue;
        return (
          <button
            key={`${item.label}-${idx}`}
            type="button"
            onClick={() => handleClick(item)}
            disabled={isLocked && !isSelected}
            className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-sm transition-colors ${
              isSelected
                ? "border-brand-teal bg-[#E7F8F5] font-medium text-brand-teal"
                : isLocked
                  ? "cursor-not-allowed border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] opacity-40"
                  : "border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] hover:bg-[var(--color-bg-hover)]"
            }`}
          >
            <span>{item.label}</span>
            {isSelected ? (
              <span aria-hidden="true" className="text-brand-teal">&#x2713;</span>
            ) : (
              <span aria-hidden="true" className="text-[var(--color-text-secondary)]">&#x203a;</span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default McpQuickActions;
