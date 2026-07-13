import React from "react";
import { useTranslation } from "react-i18next";

import { McpCellValue, type McpCell } from "./McpCellValue";

interface TableColumn {
  key: string;
  label: string;
}

interface TableData {
  columns?: TableColumn[];
  rows?: Array<Record<string, McpCell>>;
  emptyText?: string;
}

export interface McpTablePayload {
  title?: string;
  data?: TableData;
  [key: string]: unknown;
}

/** Column-headed data table with chip-cell support. Display-only in v1. */
export const McpTable: React.FC<{ payload: McpTablePayload }> = ({ payload }) => {
  const { t } = useTranslation('emptyState');
  const data = (payload?.data ?? {}) as TableData;
  const columns = Array.isArray(data.columns) ? data.columns : [];
  const rows = Array.isArray(data.rows) ? data.rows : [];

  if (columns.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded border border-[var(--color-border-default)]">
      {payload.title && (
        <div className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] px-3 py-2 text-sm font-medium">
          {payload.title}
        </div>
      )}
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] text-left text-xs uppercase tracking-wide text-[var(--color-text-secondary)]">
            {columns.map((col) => (
              <th key={col.key} className="px-3 py-2 font-medium">
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-3 py-4 text-center text-[var(--color-text-secondary)]"
              >
                {data.emptyText ?? t('generic?.noData')}
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr
                key={idx}
                className="border-b border-[var(--color-border-default)] last:border-b-0"
              >
                {columns.map((col) => (
                  <td key={col.key} className="px-3 py-2 align-top">
                    <McpCellValue value={row[col.key]} />
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
};

export default McpTable;
