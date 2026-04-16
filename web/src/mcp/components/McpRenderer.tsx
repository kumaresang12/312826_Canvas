import React, { useCallback, useRef, useState } from "react";

import { API_BASE_URL, postHitlResponse } from "../../api/session-api";
import { getAccessToken } from "../../auth/authUtils";
import { usePostCustomMessage } from "../../contexts/CustomMessageContext";
import {
  emitAssistantThinkingStart,
  emitAssistantThinkingStop,
} from "../../events/chatEvents";
import { useMcpParser } from "../hooks/useMcpParser";
import { useMcpValidator } from "../hooks/useMcpValidator";

import DashboardRenderer from "../../chat/mcp/DashboardRenderer";

import { McpForm } from "./McpForm";
import { McpTab } from "./McpTab";
import { McpMetricCard } from "./McpMetricCard";
import type { MetricValue } from "./McpMetricCard";

/** Minimal message shape for MCP_UI: type and stringified JSON content */
export interface McpRendererProps {
  response: { type: "MCP_UI"; content?: string };
  /** Called when user clicks Continue – serialized form data is sent to stream API (same as metadata submit) */
  onConfirmSubmit?: (responseText: string) => void | Promise<void>;
  /** PPT tool invocation props – mirrors DynamicFormRenderer generate-ppt flow */
  chatSessionId?: string;
  projectId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  onAddUserMessageOnly?: (content: string) => void;
}

/** Shape of a single metrics-table row after JSON.parse */
interface MetricsRowData {
  metric: string;
  valueDriver: string;
  unit: string;
  trend: string;
  asIs: number;
  ambition: number;
}

/** Try to parse a JSON string as a metrics-table row array. Returns null on failure. */
function tryParseMetricsRows(value: string): MetricsRowData[] | null {
  try {
    const parsed = JSON.parse(value);
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      typeof parsed[0] === "object" &&
      "metric" in parsed[0] &&
      "valueDriver" in parsed[0]
    ) {
      return parsed as MetricsRowData[];
    }
  } catch {
    /* not JSON – ignore */
  }
  return null;
}

/**
 * Format metrics rows as a readable text block for the chat bubble.
 *
 * Example output:
 *   Value Driver Metrics
 *   ─────────────────────
 *   • Digital Channels
 *     Metric: Total Cost to Serve …
 *     Unit: %  |  Trend: Decreasing
 *     As-Is: 60  |  Ambition: 40
 */
function formatMetricsForChat(rows: MetricsRowData[]): string {
  const lines: string[] = ["Value Driver Metrics", "─".repeat(30)];
  rows.forEach((r) => {
    lines.push(`• ${r.valueDriver}`);
    lines.push(`  Metric: ${r.metric}`);
    lines.push(`  Unit: ${r.unit}  |  Trend: ${r.trend}`);
    lines.push(`  As-Is: ${r.asIs}  |  Ambition: ${r.ambition}`);
    lines.push("");
  });
  return lines.join("\n").trimEnd();
}

/**
 * Serialize MCP form data for the stream API.
 *  – plain strings → "Label: value"
 *  – arrays (multiselect) → "Label: a, b, c"
 *  – JSON metrics rows → readable table block
 */
function serializeFormDataToResponse(
  formData: Record<string, unknown>,
): string {
  const lines: string[] = [];
  Object.entries(formData).forEach(([label, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value) && value.length > 0) {
      lines.push(`${label}: ${(value as string[]).join(", ")}`);
    } else if (typeof value === "string" && value.trim()) {
      // Check whether the string is a JSON-encoded metrics table
      const metricsRows = tryParseMetricsRows(value);
      if (metricsRows) {
        lines.push(formatMetricsForChat(metricsRows));
      } else {
        lines.push(`${label}: ${value.trim()}`);
      }
    }
  });
  return lines.join("\n");
}

/** Check if form has any non-empty values */
function hasFormValues(formData: Record<string, unknown>): boolean {
  return Object.values(formData).some((value) => {
    if (value === undefined || value === null) return false;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "string") return value.trim().length > 0;
    return true;
  });
}

export const McpRenderer: React.FC<McpRendererProps> = ({
  response,
  onConfirmSubmit,
  chatSessionId,
  projectId,
  onAppendPPTArtifact,
  onGeneratePPTFailed,
  onAddUserMessageOnly,
}) => {
  const parsed = useMcpParser(response.content);
  const { validate, fieldErrors } = useMcpValidator(parsed);
  const formDataRef = useRef<Record<string, unknown>>({});
  const [showContinueButton, setShowContinueButton] = useState(false);
  const postCustomMessage = usePostCustomMessage();

  const handleFormDataChange = useCallback(
    (formData: Record<string, unknown>) => {
      formDataRef.current = formData;
      setShowContinueButton(hasFormValues(formData));
    },
    [],
  );

  const handleConfirmDetails = useCallback(() => {
    if (!validate(formDataRef.current)) {
      return;
    }

    const readableText = serializeFormDataToResponse(formDataRef.current);

    // Send the readable text to the stream — it becomes the user bubble AND is forwarded to IH.
    if (onConfirmSubmit && readableText.trim()) {
      void Promise.resolve(onConfirmSubmit(readableText));
    }

    // Dev mock: if the submitted form contains value-driver selections,
    // simulate the IH response by injecting a carousel with
    // value levers & processes for only the selected drivers.
    if (import.meta.env.DEV) {
      const allMockDrivers: Record<
        string,
        Array<{ category: string; items: string[] }>
      > = {
        Scalability: [
          {
            category: "Value Levers",
            items: [
              "Cloud Infrastructure",
              "Auto-scaling Architecture",
              "Distributed Computing",
            ],
          },
          {
            category: "Processes",
            items: [
              "Capacity Planning",
              "Load Balancing",
              "Performance Monitoring",
            ],
          },
        ],
        Efficiency: [
          {
            category: "Value Levers",
            items: [
              "Process Automation",
              "Resource Optimisation",
              "Waste Reduction",
            ],
          },
          {
            category: "Processes",
            items: [
              "Lean Operations",
              "Continuous Improvement",
              "Workflow Streamlining",
            ],
          },
        ],
        "Digital Channels": [
          {
            category: "Value Levers",
            items: [
              "Omni-channel Integration",
              "Customer Self-Service",
              "Mobile-first Strategy",
            ],
          },
          {
            category: "Processes",
            items: [
              "Channel Management",
              "Digital Onboarding",
              "Cross-channel Analytics",
            ],
          },
        ],
      };

      // Find which value drivers were selected in the form data
      const selectedDrivers = Object.values(formDataRef.current)
        .filter(Array.isArray)
        .flat() as string[];

      const matched = selectedDrivers
        .filter((d) => d in allMockDrivers)
        .map((d) => ({ label: d, children: allMockDrivers[d] }));

      if (matched.length > 0) {
        const carouselPayload = {
          responseType: "ui",
          uiKind: "inputForm",
          data: {
            fields: [
              {
                type: "carousel",
                label: "Value Levers & Processes",
                carouselSlides: matched,
              },
            ],
          },
        };
        // Delay slightly so the user message renders first
        setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent("mcp-card-action", {
              detail: {
                type: "mcp-ui",
                content: JSON.stringify(carouselPayload),
              },
            }),
          );
        }, 600);

        // After the carousel, dispatch a Value Driver Metrics table
        // Each selected driver produces one metrics row.
        const metricsRowMockData: Record<
          string,
          { metric: string; asIs: number; ambition: number }
        > = {
          Scalability: {
            metric:
              "Throughput Capacity per Node in Peak Hours for Enterprise Workloads",
            asIs: 45,
            ambition: 80,
          },
          Efficiency: {
            metric:
              "Operational Cost Ratio of Automated vs Manual Processes Across Business Units",
            asIs: 70,
            ambition: 35,
          },
          "Digital Channels": {
            metric:
              "Total Cost to Serve Banking Customers via Mobile Banking Channel (Including Web-Based and Mobile Applications) per Retail Banking Customer",
            asIs: 60,
            ambition: 40,
          },
        };

        const metricsRows = selectedDrivers
          .filter((d) => d in metricsRowMockData)
          .map((d) => ({
            metric: metricsRowMockData[d].metric,
            valueDriver: d,
            unitOptions: ["%", "#", "$", "€"],
            unit: "%",
            trendOptions: ["Increasing", "Decreasing", "Stable"],
            trend:
              d === "Efficiency" || d === "Digital Channels"
                ? "Decreasing"
                : "Increasing",
            asIfValue: metricsRowMockData[d].asIs,
            ambitionValue: metricsRowMockData[d].ambition,
          }));

        if (metricsRows.length > 0) {
          // Open metrics table in a new canvas tab instead of chat panel
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent("open-metrics-table", {
                detail: {
                  tabId: `metrics-table-${Date.now()}`,
                  data: metricsRows,
                  title: "Value Driver Metrics",
                },
              }),
            );
          }, 1200);
        }
      }
    }
  }, [onConfirmSubmit, onAddUserMessageOnly, validate]);

  /** Handles "No, Thanks" (action=refresh): sends to custom message API and displays in chat */
  const handleNoThanks = useCallback(
    (value: string) => {
      const messageText = value.trim() || "No, Thanks";
      // Send to custom API with addToChat: true so the message is displayed in the chat interface
      void postCustomMessage(messageText, { addToChat: true });
    },
    [postCustomMessage],
  );

  /** Calls generalized /v1/tools/invoke with the tool-name from the button payload */
  const handleInvokeTool = useCallback(
    async (toolName?: string) => {
      if (!chatSessionId || !onAppendPPTArtifact) {
        onGeneratePPTFailed?.();
        return;
      }

      onAddUserMessageOnly?.("Yes, Generate PPT");

      const token = getAccessToken();
      if (!token) {
        onGeneratePPTFailed?.();
        return;
      }

      emitAssistantThinkingStart(chatSessionId);
      try {
        const params = new URLSearchParams();
        params.set("tool_name", toolName ?? "generate-ppt");
        params.set("chat_id", chatSessionId);
        if (projectId) params.set("project_id", projectId);
        const url = `${API_BASE_URL}/v1/tools/invoke?${params.toString()}`;
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          onGeneratePPTFailed?.();
          return;
        }
        const data = (await res.json()) as {
          presigned_url?: string;
          presignedUrl?: string;
          key?: string;
          tools_response?: { key?: string };
        };
        const presignedUrl = data?.presigned_url ?? data?.presignedUrl;
        const key = data?.key ?? data?.tools_response?.key;
        if (presignedUrl) {
          onAppendPPTArtifact(presignedUrl, key);
        } else {
          onGeneratePPTFailed?.();
        }
      } catch {
        onGeneratePPTFailed?.();
      } finally {
        emitAssistantThinkingStop(chatSessionId);
      }
    },
    [
      chatSessionId,
      projectId,
      onAppendPPTArtifact,
      onGeneratePPTFailed,
      onAddUserMessageOnly,
    ],
  );

  /** "select" action on a workbench card — POST to /v1/hitl/response with HITL correlation fields. */
  const handleCardSelect = useCallback(
    async (cardTitle: string, value?: string) => {
      if (!parsed) return;

      onAddUserMessageOnly?.(cardTitle);
      emitAssistantThinkingStart(chatSessionId ?? "");

      const p = parsed as Record<string, unknown>;
      let parsedPayload: unknown = value;
      if (typeof value === "string") {
        try {
          parsedPayload = JSON.parse(value);
        } catch {
          /* keep as string */
        }
      }
      try {
        await postHitlResponse({
          workflow_id: p.workflow_id as string | undefined,
          request_id: p.request_id as string | undefined,
          step_id: p.step_id as string | undefined,
          tool_name: p.tool_name as string | undefined,
          scenario: (p.scenario as string | undefined) ?? "missing_input",
          payload: parsedPayload,
        });
      } catch (err) {
        console.error("[McpRenderer] HITL response POST error:", err);
        emitAssistantThinkingStop(chatSessionId ?? "");
      }
    },
    [parsed, chatSessionId, onAddUserMessageOnly],
  );

  /** Handle card action clicks. "view" injects a follow-up MCP_UI with value drivers checkbox list.
   *  "dismiss" sends a chat message like the "No, Thanks" flow. */
  const handleCardAction = useCallback(
    (action: string, cardTitle: string, value?: string) => {
      if (action === "select") {
        void handleCardSelect(cardTitle, value);
        return;
      }
      if (action === "view") {
        // Step 1: show a plain multiselect checkbox list of value drivers.
        // After the user selects items and clicks Continue, the form data
        // is sent to the stream API. IH then responds with a
        // carousel containing the value levers & processes for
        // the selected drivers.
        const followUp: Record<string, unknown> = {
          responseType: "ui",
          uiKind: "inputForm",
          data: {
            fields: [
              {
                type: "multiselect",
                label: `Select Value Drivers — ${cardTitle}`,
                data: [
                  { value: "0", label: "Scalability" },
                  { value: "1", label: "Efficiency" },
                  { value: "2", label: "Digital Channels" },
                ],
                required: false,
              },
            ],
          },
        };
        // Dispatch a custom event so AppShell / __injectMcpUI can pick it up in dev,
        // and in production the same processSSEMessage path is used.
        window.dispatchEvent(
          new CustomEvent("mcp-card-action", {
            detail: { type: "mcp-ui", content: JSON.stringify(followUp) },
          }),
        );
      } else if (action === "dismiss") {
        const messageText = `Dismissed: ${cardTitle}`;
        void postCustomMessage(messageText, { addToChat: true });
      }
    },
    [postCustomMessage, handleCardSelect],
  );

  /** Handle button view/continue action – triggers MCP UI flow (opens Value Drivers flow chart in new canvas tab) */
  const handleButtonViewAction = useCallback((label: string) => {
    // Value Drivers data for the React Flow chart
    const valueDriversData = {
      valueDrivers: [
        {
          id: "vd_1",
          name: "Digital Channels",
          metric: "Digital Channels CSAT",
          valueLevers: [
            {
              id: "vl_1",
              name: "Introduce Online Onboarding & E-KYC Compliance Processes (NTB)",
              kpi: "Turn Around Time (TAT)",
              processes: [
                { id: "p_1", name: "Request Onboarding" },
                { id: "p_2", name: "Migrate & Host Data" },
              ],
            },
            {
              id: "vl_2",
              name: "Optimize Website Content to Engage Customers",
              kpi: "Average Time Spent",
              processes: [
                { id: "p_3", name: "Execute Campaigns" },
                { id: "p_4", name: "Measure Brand Awareness" },
                { id: "p_5", name: "Execute Search Marketing" },
              ],
            },
          ],
        },
        {
          id: "vd_2",
          name: "Efficiency",
          metric: "Average Latency Time",
          valueLevers: [
            {
              id: "vl_3",
              name: "Enhance Data Security Measures (Firewall, Anti-Virus)",
              kpi: "# of Intrusion Attempts",
              processes: [
                { id: "p_6", name: "Architecture Governance" },
                { id: "p_2b", name: "Migrate & Host Data" },
              ],
            },
          ],
        },
        {
          id: "vd_3",
          name: "Scalability",
          metric: "Response Time Under Load",
          valueLevers: [
            {
              id: "vl_4",
              name: "Integrate Biometric/Image Recognition for Enhanced Privacy",
              kpi: "# of Intrusion Attempts",
              processes: [
                { id: "p_6b", name: "Architecture Governance" },
                { id: "p_1b", name: "Request Onboarding" },
              ],
            },
            {
              id: "vl_5",
              name: "Develop Self-Service Digital Apps for Treasury Management",
              kpi: "% Utilization of Features",
              processes: [
                { id: "p_3b", name: "Execute Campaigns" },
                { id: "p_5b", name: "Execute Search Marketing" },
              ],
            },
          ],
        },
      ],
    };

    // Dispatch event to open Value Drivers flow chart in a new canvas tab
    window.dispatchEvent(
      new CustomEvent("open-mcp-form", {
        detail: {
          tabId: `value-drivers-${Date.now()}`,
          data: valueDriversData,
          title: `Value Drivers — ${label}`,
        },
      }),
    );
  }, []);

  if (parsed == null) {
    return (
      <div className="mcp-renderer mcp-renderer--error" role="alert">
        Unable to load MCP content.
      </div>
    );
  }

  const uiKind = parsed.uiKind;
  const isInputForm = uiKind === "inputForm";
  const isButtonOnly = uiKind === "button";
  const isCard = uiKind === "card";
  const isMetricCard = uiKind === "metricCard";
  const isTabComponent = uiKind === "tabcomponent";

  if (uiKind === "dashboard") {
    return (
      <DashboardRenderer
        response={response}
        onConfirmSubmit={onConfirmSubmit}
      />
    );
  }

  if (isMetricCard) {
    const data = parsed.data as
      | {
          primary?: MetricValue;
          secondary?: MetricValue[];
          metadata?: Record<string, unknown>;
        }
      | undefined;

    return (
      <McpMetricCard
        title={parsed.title as string | undefined}
        primary={data?.primary}
        secondary={data?.secondary}
        metadata={data?.metadata}
      />
    );
  }

  if (isInputForm || isButtonOnly || isCard || isTabComponent) {
    return (
      <div className="mcp-form">
        {isTabComponent ? (
          <McpTab
            label={parsed.title as string | undefined}
            data={parsed.tabComponent}
            onFormDataChange={handleFormDataChange}
            onButtonInvoke={(toolName) => void handleInvokeTool(toolName)}
            onButtonRefresh={handleNoThanks}
            onCardAction={handleCardAction}
            onButtonViewAction={handleButtonViewAction}
            fieldErrors={fieldErrors}
          />
        ) : (
          <McpForm
            config={{ fields: parsed.fields }}
            onFormDataChange={handleFormDataChange}
            onButtonInvoke={(toolName) => void handleInvokeTool(toolName)}
            onButtonRefresh={handleNoThanks}
            onCardAction={handleCardAction}
            onButtonViewAction={handleButtonViewAction}
            fieldErrors={fieldErrors}
          />
        )}
        {(isInputForm || isTabComponent) && showContinueButton && (
          <button
            type="button"
            className="mcp-form__continue-btn"
            onClick={handleConfirmDetails}
          >
            Continue
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mcp-renderer mcp-renderer--fallback">
      Unsupported MCP UI type: {String(uiKind ?? "unknown")}.
    </div>
  );
};
