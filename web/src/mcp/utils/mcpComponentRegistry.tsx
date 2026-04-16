/**
 * mcpComponentRegistry — maps MCP uiKind values to React components.
 *
 * COMPONENT LAYER — resolves which React component renders a given uiKind.
 *
 * How to add a new canvas component:
 *   1. Import the component at the top of this file.
 *   2. Add a `[uiKind]: MyComponent` entry to COMPONENT_REGISTRY.
 *   No other file needs changing — the orchestrator and tab store are uiKind-agnostic.
 *
 * The fallback component is rendered for any uiKind not listed here.
 */

import type { ComponentType } from "react";
import React from "react";

import McpFocusArea from "../components/McpFocusArea";
import BpmnDiagramViewer from "../../components/BpmnDiagramViewer";
import DashboardRenderer from "../../chat/mcp/DashboardRenderer";
import { McpTab } from "../components/McpTab";
import type { MetricsRow } from "../components/McpMetricsTable";
import { McpMetricsTable } from "../components/McpMetricsTable";
import { ValueDriversFlow } from "../components/ValueDriversFlow";
import type { ValueDriversData } from "../components/ValueDriversFlow";
import { parseMcpMessageContent } from "../hooks/useMcpParser";

// ---------------------------------------------------------------------------
// Fallback component (rendered for unknown uiKinds)
// ---------------------------------------------------------------------------

interface FallbackCanvasProps {
  uiKind?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
}

/**
 * FallbackCanvasComponent — shown for canvas uiKinds that have no dedicated renderer.
 * Renders the raw JSON payload so developers can see the data during development.
 */
export const FallbackCanvasComponent: React.FC<FallbackCanvasProps> = ({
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

// ---------------------------------------------------------------------------
// Wrapper: adapt existing DashboardRenderer to the registry's props contract.
//
// DashboardRenderer expects { response: { type: 'MCP_UI'; content?: string } }
// but the registry passes the raw `data` object and `uiKind` as props.
// This thin adapter re-serialises the data back into the expected shape.
// ---------------------------------------------------------------------------

interface CanvasDashboardAdapterProps {
  uiKind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

const CanvasDashboardAdapter: React.FC<CanvasDashboardAdapterProps> = ({
  uiKind,
  data,
  onConfirmSubmit,
}) => {
  const content = React.useMemo(
    () => JSON.stringify({ uiKind, data }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(data), uiKind],
  );
  return (
    <DashboardRenderer
      response={{ type: "MCP_UI", content }}
      onConfirmSubmit={onConfirmSubmit}
    />
  );
};

// ---------------------------------------------------------------------------
// Wrapper: McpMetricsTable registry adapter
// ---------------------------------------------------------------------------

interface CanvasTableAdapterProps {
  uiKind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
}

const CanvasTableAdapter: React.FC<CanvasTableAdapterProps> = ({ data }) => {
  // data may be an array of MetricsRow or an object with a rows property
  const rows = React.useMemo<MetricsRow[]>(() => {
    if (Array.isArray(data)) return data as MetricsRow[];
    if (data && Array.isArray((data as { rows?: unknown }).rows))
      return (data as { rows: MetricsRow[] }).rows;
    return [];
  }, [data]);
  return <McpMetricsTable rows={rows} />;
};

// ---------------------------------------------------------------------------
// Wrapper: McpTab registry adapter
// ---------------------------------------------------------------------------

interface CanvasTabComponentAdapterProps {
  uiKind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
}

const CanvasTabComponentAdapter: React.FC<CanvasTabComponentAdapterProps> = ({
  data,
  onConfirmSubmit,
}) => {
  const tabComponent = React.useMemo(() => {
    const parsed = parseMcpMessageContent(
      JSON.stringify({ uiKind: "tabcomponent", data }),
    );
    return parsed?.tabComponent ?? null;
  }, [data]);

  const handleFormDataChange = React.useCallback(
    (formData: Record<string, unknown>) => {
      if (onConfirmSubmit && Object.keys(formData).length > 0) {
        // Expose form data upstream so canvas can submit it if needed
        void Promise.resolve(onConfirmSubmit(JSON.stringify(formData)));
      }
    },
    [onConfirmSubmit],
  );

  if (!tabComponent) {
    return (
      <div
        style={{
          padding: 24,
          color: "var(--color-text-secondary)",
          fontSize: 14,
        }}
      >
        No tab data available.
      </div>
    );
  }

  return <McpTab data={tabComponent} onFormDataChange={handleFormDataChange} />;
};

// ---------------------------------------------------------------------------
// Wrapper: ValueDriversFlow registry adapter
// ---------------------------------------------------------------------------

interface CanvasValueDriversFlowAdapterProps {
  uiKind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;
  title?: string;
}

const CanvasValueDriversFlowAdapter: React.FC<
  CanvasValueDriversFlowAdapterProps
> = ({ data, title }) => {
  const flowData = React.useMemo<ValueDriversData>(() => {
    if (data && Array.isArray(data.valueDrivers))
      return data as ValueDriversData;
    return { valueDrivers: [] };
  }, [data]);
  return <ValueDriversFlow data={flowData} title={title} />;
};

// ---------------------------------------------------------------------------
// Registry map — uiKind → component
//
// Components must accept at minimum: { uiKind: string; data: any }
// Additional props (e.g. onConfirmSubmit) are forwarded by CanvasMcpPanel.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Wrapper: BpmnDiagramViewer registry adapter
// ---------------------------------------------------------------------------

interface CanvasBpmnAdapterProps {
  uiKind: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: any;
  bpmnXml?: string;
}

const CanvasBpmnAdapter: React.FC<CanvasBpmnAdapterProps> = ({
  data,
  bpmnXml,
}) => {
  const xml =
    bpmnXml ?? (data as { bpmnXml?: string } | undefined)?.bpmnXml ?? "";
  if (!xml) {
    return (
      <div
        style={{
          padding: 24,
          color: "var(--color-text-secondary)",
          fontSize: 14,
        }}
      >
        No BPMN XML provided.
      </div>
    );
  }
  return <BpmnDiagramViewer xml={xml} className="bpmn-canvas-tab" />;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const COMPONENT_REGISTRY: Record<string, ComponentType<any>> = {
  dashboard: CanvasDashboardAdapter,
  metricsTable: CanvasTableAdapter,
  table: CanvasTableAdapter,
  "focus-area": McpFocusArea,
  tabcomponent: CanvasTabComponentAdapter,
  valueDriversFlow: CanvasValueDriversFlowAdapter,
  bpmn: CanvasBpmnAdapter,
  // Future kinds — just add entries here:
  // graph: GraphComponent,
  // carousel: CarouselCanvasAdapter,
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns the registered React component for `uiKind`, or `FallbackCanvasComponent`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function resolveCanvasComponent(uiKind: string): ComponentType<any> {
  return COMPONENT_REGISTRY[uiKind] ?? FallbackCanvasComponent;
}

/**
 * Generates a human-readable tab title from a uiKind when the payload does not
 * provide one explicitly.
 *
 * Examples: 'dashboard' → 'Dashboard', 'valueDriversFlow' → 'Value Drivers Flow'
 */
export function generateTabTitle(uiKind: string): string {
  // Split on camelCase boundaries, capitalise each word
  return uiKind
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}
