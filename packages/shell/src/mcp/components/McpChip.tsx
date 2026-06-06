import React from "react";

export type McpChipTone =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger";

export interface McpChipProps {
  text: string;
  tone?: McpChipTone;
}

const TONE_CLASSES: Record<McpChipTone, string> = {
  neutral: "bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]",
  info: "bg-blue-100 text-blue-800",
  success: "bg-green-100 text-green-800",
  warning: "bg-amber-100 text-amber-800",
  danger: "bg-red-100 text-red-800",
};

/** Rounded pill used by table cells and keyValueGrid values. */
export const McpChip: React.FC<McpChipProps> = ({ text, tone = "neutral" }) => {
  const cls = TONE_CLASSES[tone] ?? TONE_CLASSES.neutral;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}
    >
      <span className="mr-1 h-1.5 w-1.5 rounded-full bg-current opacity-60" />
      {text}
    </span>
  );
};

export default McpChip;
