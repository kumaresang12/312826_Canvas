import React from "react";

import { McpPrimitiveDispatch, type McpPrimitivePayload } from "./McpPrimitiveDispatch";

interface CompositeData {
  children?: McpPrimitivePayload[];
}

export interface McpCompositePayload {
  data?: CompositeData;
  [key: string]: unknown;
}

/** Generic stacker — renders each child via McpPrimitiveDispatch in order. */
export const McpComposite: React.FC<{ payload: McpCompositePayload }> = ({
  payload,
}) => {
  const children = Array.isArray(payload?.data?.children) ? payload!.data!.children! : [];
  if (children.length === 0) return null;
  return (
    <div className="space-y-4">
      {children.map((child, idx) => (
        <McpPrimitiveDispatch key={idx} payload={child} />
      ))}
    </div>
  );
};

export default McpComposite;
