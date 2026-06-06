import React, { useCallback } from "react";

import { McpPrimitiveDispatch, type McpPrimitivePayload } from "./McpPrimitiveDispatch";

interface ActionItem {
  label: string;
  prompt?: string;
}

interface MetaItem {
  text?: string;
}

interface RecordViewData {
  kicker?: string;
  title?: string;
  primaryAction?: ActionItem;
  meta?: MetaItem[];
  body?: McpPrimitivePayload[];
  description?: string;
}

export interface McpRecordViewPayload {
  data?: RecordViewData;
  [key: string]: unknown;
}

/**
 * Top-level record layout: kicker chip + title + primary action button on
 * top, meta row underneath, body of child MCP UI payloads below. Body
 * children render recursively via McpPrimitiveDispatch (so a recordView can
 * embed table, keyValueGrid, etc.).
 */
export const McpRecordView: React.FC<{ payload: McpRecordViewPayload }> = ({
  payload,
}) => {
  const data = (payload?.data ?? {}) as RecordViewData;
  const action = data.primaryAction;

  const handlePrimaryAction = useCallback(() => {
    if (!action) return;
    const prompt = (action.prompt && action.prompt.trim()) || action.label;
    if (!prompt) return;
    window.dispatchEvent(
      new CustomEvent("send-user-prompt", { detail: { prompt } }),
    );
  }, [action]);

  return (
    <article className="space-y-4 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-5">
      {/* Top bar: kicker + title (left), primary action (right) */}
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          {data.kicker && (
            <div className="mb-1 text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
              {data.kicker}
            </div>
          )}
          {data.title && (
            <h2 className="truncate text-xl font-semibold">{data.title}</h2>
          )}
        </div>
        {action && (
          <button
            type="button"
            onClick={handlePrimaryAction}
            className="shrink-0 rounded bg-gradient-to-r from-teal-500 to-emerald-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-90"
          >
            {action.label}
          </button>
        )}
      </header>

      {/* Meta row */}
      {Array.isArray(data.meta) && data.meta.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-secondary)]">
          {data.meta.map((m, idx) => (
            <span key={idx}>{m.text}</span>
          ))}
        </div>
      )}

      {/* Description */}
      {data.description && (
        <p className="text-sm text-[var(--color-text-default)]">{data.description}</p>
      )}

      {/* Body children */}
      {Array.isArray(data.body) && data.body.length > 0 && (
        <div className="space-y-4">
          {data.body.map((child, idx) => (
            <McpPrimitiveDispatch key={idx} payload={child} />
          ))}
        </div>
      )}
    </article>
  );
};

export default McpRecordView;
