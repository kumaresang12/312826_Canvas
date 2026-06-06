/**
 * mcpComponentRegistry — maps MCP uiKind values to React components.
 *
 * COMPONENT LAYER — resolves which React component renders a given uiKind.
 */

import type { ComponentType } from "react";
import React from "react";

import { MarketplaceDashboard } from "../../components/dashboard/MarketplaceDashboard";
import AmsTicketDetails from "../components/AmsTicketDetails";
import { McpDocumentViewer } from "../components/McpDocumentViewer";
import type { CanvasComponentProps } from "../types/canvasTypes";

export const FallbackCanvasComponent: React.FC<CanvasComponentProps> = ({
  uiKind,
  data,
}) => (
  <div
    style={{
      padding: 24,
      fontFamily: "var(--font-mono, monospace)",
      fontSize: 13,
      color: "var(--color-text-secondary)",
    }}
  >
    <p style={{ marginBottom: 8, fontWeight: 600 }}>
      Canvas renderer for <code>&ldquo;{uiKind ?? "unknown"}&rdquo;</code> is
      not yet registered.
    </p>
    <pre
      style={{
        background: "var(--color-bg-subtle)",
        padding: 12,
        borderRadius: 6,
        overflow: "auto",
        maxHeight: 400,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}
    >
      {JSON.stringify(data, null, 2)}
    </pre>
  </div>
);

const CanvasDashboardAdapter: React.FC<CanvasComponentProps> = () => {
  return <MarketplaceDashboard />;
};

type ViewerMode = "auto" | "office" | "google";

const CanvasDocumentViewerAdapter: React.FC<CanvasComponentProps> = ({
  data,
}) => {
  const payload =
    data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};

  const documents = Array.isArray(payload.documents)
    ? payload.documents
        .map((doc) => {
          if (!doc || typeof doc !== "object") return null;
          const item = doc as Record<string, unknown>;
          const url = typeof item.url === "string" ? item.url : undefined;
          if (!url) return null;
          const itemViewer: ViewerMode | undefined =
            item.viewer === "auto" ||
            item.viewer === "office" ||
            item.viewer === "google"
              ? item.viewer
              : undefined;
          return {
            label: typeof item.label === "string" ? item.label : undefined,
            url,
            fileName:
              typeof item.fileName === "string" ? item.fileName : undefined,
            fileType:
              typeof item.fileType === "string" ? item.fileType : undefined,
            viewer: itemViewer,
            height: typeof item.height === "number" ? item.height : undefined,
            downloadUrl:
              typeof item.downloadUrl === "string"
                ? item.downloadUrl
                : undefined,
          };
        })
        .filter((doc): doc is NonNullable<typeof doc> => doc !== null)
    : undefined;

  return (
    <McpDocumentViewer
      label={typeof payload.label === "string" ? payload.label : undefined}
      url={typeof payload.url === "string" ? payload.url : undefined}
      documents={documents}
      fileName={
        typeof payload.fileName === "string" ? payload.fileName : undefined
      }
      fileType={
        typeof payload.fileType === "string" ? payload.fileType : undefined
      }
      viewer={
        payload.viewer === "auto" ||
        payload.viewer === "office" ||
        payload.viewer === "google"
          ? payload.viewer
          : undefined
      }
      height={typeof payload.height === "number" ? payload.height : undefined}
      downloadUrl={
        typeof payload.downloadUrl === "string"
          ? payload.downloadUrl
          : undefined
      }
    />
  );
};

const CanvasAmsTicketDetailsAdapter: React.FC<CanvasComponentProps> = ({
  data,
}) => {
  const payloadData =
    data && typeof data === "object" && !Array.isArray(data) ? data : undefined;

  return <AmsTicketDetails payload={{ data: payloadData }} />;
};

export const COMPONENT_REGISTRY: Record<
  string,
  ComponentType<CanvasComponentProps>
> = {
  dashboard: CanvasDashboardAdapter,
  documentViewer: CanvasDocumentViewerAdapter,
  document: CanvasDocumentViewerAdapter,
  amsticketdetails: CanvasAmsTicketDetailsAdapter,
};

export function resolveCanvasComponent(
  uiKind: string,
): ComponentType<CanvasComponentProps> {
  return COMPONENT_REGISTRY[uiKind] ?? FallbackCanvasComponent;
}

export function generateTabTitle(uiKind: string): string {
  return uiKind
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}
