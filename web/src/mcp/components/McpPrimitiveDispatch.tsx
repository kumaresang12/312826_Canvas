import React from "react";

import { McpComposite } from "./McpComposite";
import AmsTicketDetails from "./AmsTicketDetails";
import { McpKeyValueGrid } from "./McpKeyValueGrid";
import { McpQuickActions } from "./McpQuickActions";
import { McpRecordView } from "./McpRecordView";
import { McpTable } from "./McpTable";

/**
 * Dispatch a single MCP UI payload (already parsed JSON) to the matching
 * primitive renderer. Used by `composite.children` and `recordView.body` to
 * recurse without going through McpRenderer's full chat-message pipeline.
 *
 * Returns null when the payload has no recognized uiKind.
 */
export interface McpPrimitivePayload {
  uiKind?: string;
  data?: unknown;
  [key: string]: unknown;
}

export const McpPrimitiveDispatch: React.FC<{
  payload: McpPrimitivePayload;
  initialValues?: Record<string, unknown>;
}> = ({ payload, initialValues }) => {
  if (!payload || typeof payload !== "object") return null;
  const uiKind = typeof payload.uiKind === "string" ? payload.uiKind : null;
  if (!uiKind) return null;

  // Runtime shape was already validated by Ajv before reaching this point.
  // The per-uiKind payload types accept extra props (additionalProperties),
  // so cast through unknown for each branch.
  switch (uiKind) {
    case "recordView":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <McpRecordView payload={payload as any} />;
    case "table":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <McpTable payload={payload as any} />;
    case "keyValueGrid":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <McpKeyValueGrid payload={payload as any} />;
    case "composite":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <McpComposite payload={payload as any} />;
    case "quickActions":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <McpQuickActions payload={payload as any} initialValues={initialValues} />;
    case "amsticketdetails":
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return <AmsTicketDetails payload={payload as any} />;
    default:
      return null;
  }
};

export default McpPrimitiveDispatch;
