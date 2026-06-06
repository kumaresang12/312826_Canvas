import type { ComponentType } from "react";

export type TabMode = "new" | "reuse" | "auto";

export interface McpCanvasPayload {
  uiKind: string;
  id?: string;
  title?: string;
  data?: unknown;
  tabMode?: TabMode;
  stepKey?: string;
}

export interface CanvasComponentProps {
  uiKind: string;
  data?: unknown;
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

export interface CanvasTab {
  id: string;
  title: string;
  component: ComponentType<CanvasComponentProps>;
  data?: unknown;
  active: boolean;
  uiKind: string;
  stepKey?: string;
  updatedAt: number;
}
