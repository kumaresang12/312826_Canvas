import React from "react";

import { McpChip, type McpChipTone } from "./McpChip";

/** Schema for a cell value (matches $defs/cellValue in appUiSchema). */
export type McpCell =
  | string
  | number
  | boolean
  | null
  | {
      kind: "text" | "chip";
      text?: string;
      tone?: McpChipTone;
      [key: string]: unknown;
    };

export interface McpCellValueProps {
  value: McpCell | undefined;
}

/** Render a single cell value — used by McpTable rows and McpKeyValueGrid items. */
export const McpCellValue: React.FC<McpCellValueProps> = ({ value }) => {
  if (value == null) return <span className="text-[var(--color-text-tertiary)]">—</span>;

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return <span>{String(value)}</span>;
  }

  if (typeof value === "object" && value !== null) {
    const text = typeof value.text === "string" ? value.text : "";
    if (value.kind === "chip") {
      return <McpChip text={text} tone={value.tone} />;
    }
    return <span>{text}</span>;
  }

  return null;
};

export default McpCellValue;
