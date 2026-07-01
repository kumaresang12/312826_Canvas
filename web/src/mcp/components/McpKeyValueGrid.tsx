import React from "react";

import { McpCellValue, type McpCell } from "./McpCellValue";

interface KvgItem {
  label: string;
  value?: McpCell;
}

interface KvgData {
  items?: KvgItem[];
}

export interface McpKeyValueGridPayload {
  title?: string;
  data?: KvgData;
  [key: string]: unknown;
}

/** Two-column labeled grid used for record-detail fields. */
export const McpKeyValueGrid: React.FC<{ payload: McpKeyValueGridPayload }> = ({
  payload,
}) => {
  const items = Array.isArray(payload?.data?.items) ? payload!.data!.items! : [];
  if (items.length === 0) return null;

  return (
    <div className="rounded border border-[var(--color-border-default)] p-4">
      {payload.title && (
        <div className="mb-3 text-sm font-medium">{payload.title}</div>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
        {items.map((item, idx) => (
          <div key={`${item.label}-${idx}`} className="min-w-0">
            <dt className="mb-1 text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
              {item.label}
            </dt>
            <dd className="truncate">
              <McpCellValue value={item.value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export default McpKeyValueGrid;
