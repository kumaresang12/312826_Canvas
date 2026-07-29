import React from "react";
import type { CanvasComponentProps } from "@/mcp/types/canvasTypes";
import type { AskAiBlock, AskAiBlockPagination } from "@/stores/useAskAiStore";
import { useAskAiStore } from "@/stores/useAskAiStore";
import { renderTextContent } from "./components/PlainText";
import { renderDynamicChart } from "./components/Chart";
import { renderDynamicMetrics } from "./components/MetricCard";
import { renderDynamicTable } from "./components/Table";

// Aliased as a capitalized name so React tracks useState (inside renderDynamicTable) correctly
// when rendered as <DynamicTable /> instead of called as a plain function.
const DynamicTable = renderDynamicTable;

// Map design-token color names used in chart metadata to hex values.
const COLOR_MAP: Record<string, string> = {
  "utility-green-600": "#16a34a",
  "utility-green-500": "#22c55e",
  "utility-red-500": "#ef4444",
  "utility-red-600": "#dc2626",
  "utility-blue-500": "#3b82f6",
  "utility-blue-600": "#2563eb",
  "utility-orange-500": "#f97316",
  "utility-purple-500": "#a855f7",
  "utility-yellow-500": "#eab308",
};

function resolveColor(token: string): string {
  return COLOR_MAP[token] ?? token;
}

function toColumnLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase());
}

function inferColumns(firstRow: Record<string, unknown>) {
  return Object.keys(firstRow)
    .filter((k) => k !== "id" && k !== "highlight")
    .map((k) => ({ id: k, label: toColumnLabel(k), key: k }));
}

function renderBlock(block: AskAiBlock): React.ReactNode {
  switch (block.uiKind) {
    case "mdRenderer": {
      const rows = Array.isArray(block.data)
        ? (block.data as Array<{ id: string; header: string }>)
        : [];
      return renderTextContent({
        data: {
          success: true,
          content: rows.map((d) => ({
            id: d.id,
            header: block.title ?? "",
            body: d.header,
          })),
        },
      });
    }

    case "table": {
      const rows = Array.isArray(block.data)
        ? (block.data as Record<string, unknown>[])
        : [];
      const pagination: AskAiBlockPagination = block.pagination ?? {
        page: 1,
        pageSize: rows.length,
        total: rows.length,
        pageTotal: 1,
      };
      const columns = inferColumns(rows[0] ?? {});
      return (
        <DynamicTable
          data={{ success: true, data: rows, pagination }}
          columns={columns}
          title={block.title}
          showToolbar={false}
        />
      );
    }

    case "bar-chart":
    case "line-chart":
    case "area-chart":
    case "pie-chart": {
      const meta = block.metadata ?? {};
      const chartTypeStr = block.uiKind.split("-")[0] as
        | "bar"
        | "line"
        | "area"
        | "pie"
        | "radial";
      const chartData = {
        success: true,
        chartType: chartTypeStr,
        title: meta.title ?? block.title ?? "",
        data: Array.isArray(block.data)
          ? (block.data as Record<string, unknown>[])
          : [],
        xAxisKey: meta.xAxis,
        height: meta.height,
      };
      const seriesConfig = (meta.series ?? []).map((s) => ({
        dataKey: s.dataKey,
        stroke: resolveColor(s.color),
        name: s.dataKey,
      }));
      return renderDynamicChart({
        chartData,
        bars: seriesConfig,
        lines: seriesConfig,
      });
    }

    case "metric":
      return renderDynamicMetrics({
        data: {
          success: true,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          metrics: Array.isArray(block.data) ? (block.data as any[]) : [],
        },
      });

    default:
      return null;
  }
}

export const AskAiWrapper: React.FC<CanvasComponentProps> = ({ data }) => {
  const chatSessionId =
    (data as { chatSessionId?: string } | undefined)?.chatSessionId ?? "";
  const blocks = useAskAiStore(
    (state) => state.blocksByChatId[chatSessionId] ?? [],
  );

  if (blocks.length === 0) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          padding: 32,
          textAlign: "center",
          color: "var(--color-text-primary)",
        }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
          Welcome to Ask AI
        </h2>
        <p
          style={{
            fontSize: 14,
            color: "var(--color-text-secondary)",
            margin: 0,
          }}
        >
          Your AI-powered results will appear here.
        </p>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 24,
        padding: "24px 32px",
        overflowY: "auto",
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      {blocks.map((block) => (
        <div key={block.id}>{renderBlock(block)}</div>
      ))}
    </div>
  );
};
