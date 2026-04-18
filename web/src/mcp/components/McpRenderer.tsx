import React, { useCallback, useEffect, useRef, useState } from "react";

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

  /** Extract HITL correlation fields from the parsed MCP-UI payload, if present. */
  const hitlFields = useCallback(() => {
    if (!parsed) return null;
    const p = parsed as Record<string, unknown>;
    const workflow_id = p.workflow_id as string | undefined;
    const request_id = p.request_id as string | undefined;
    if (!workflow_id && !request_id) return null;
    return {
      workflow_id,
      request_id,
      step_id: p.step_id as string | undefined,
      tool_name: p.tool_name as string | undefined,
      scenario: (p.scenario as string | undefined) ?? "missing_input",
    };
  }, [parsed]);

  /** Post a HITL decision (skip / retry / approve / reject) using correlation fields from parsed. */
  const handleHitlDecision = useCallback(
    async (value: string) => {
      const fields = hitlFields();
      if (!fields) return;
      onAddUserMessageOnly?.(value);
      emitAssistantThinkingStart(chatSessionId ?? "");
      try {
        await postHitlResponse({ ...fields, decision: value });
      } catch (err) {
        console.error("[McpRenderer] HITL decision POST error:", err);
        emitAssistantThinkingStop(chatSessionId ?? "");
      }
    },
    [hitlFields, chatSessionId, onAddUserMessageOnly],
  );

  /** Submits the input-form — routes to HITL response endpoint when correlation fields are present,
   *  otherwise falls back to the stream/chat path via onConfirmSubmit. */
  const handleConfirmDetails = useCallback(() => {
    const isValid = validate(formDataRef.current);
    if (!isValid) return;

    const readableText = serializeFormDataToResponse(formDataRef.current);
    if (!readableText.trim()) {
      console.warn('[McpRenderer] readableText is empty after serialization');
      return;
    }

    // When HITL correlation fields are present (workflow_id / request_id), the form
    // submission must go to the HITL response endpoint — NOT the stream/chat endpoint.
    // This is the case for any inputForm rendered inside a HITL flow (e.g. ambition
    // statement, process selection, etc.).
    if (hitlFields()) {
      void handleHitlDecision(readableText);
      return;
    }

    // No HITL context — fall back to sending as a new chat message (stream).
    if (!onConfirmSubmit) {
      console.warn('[McpRenderer] onConfirmSubmit is undefined — no handler wired');
      return;
    }
    void Promise.resolve(onConfirmSubmit(readableText));
  }, [onConfirmSubmit, hitlFields, handleHitlDecision, validate]);

  /** Handles "No, Thanks" / Skip / Reject (action=refresh): HITL decision when correlation fields
   *  are present, otherwise falls back to posting a custom chat message. */
  const handleNoThanks = useCallback(
    (value: string) => {
      if (hitlFields()) {
        void handleHitlDecision(value);
        return;
      }
      const messageText = value.trim() || "No, Thanks";
      void postCustomMessage(messageText, { addToChat: true });
    },
    [hitlFields, handleHitlDecision, postCustomMessage],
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

  /** Handle button select action (workbench selection) – same HITL POST as card select. */
  const handleButtonSelect = useCallback(
    (value?: string, label?: string) => {
      void handleCardSelect(label ?? "", value);
    },
    [handleCardSelect],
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

  /** Handle button view/continue action.
   *  - When HITL correlation fields are present and a `value` is provided, treat as a HITL decision.
   *  - Otherwise switch to the existing valueDriversFlow canvas tab. */
  const handleButtonViewAction = useCallback((label: string, value?: string) => {
    if (hitlFields() && value) {
      void handleHitlDecision(value);
      return;
    }
    window.dispatchEvent(
      new CustomEvent("open-mcp-canvas", {
        detail: {
          tabId: `mcp-canvas-valueDriversFlow`,
          uiKind: "valueDriversFlow",
          data: null,
          title: `Value Drivers — ${label}`,
          tabMode: "reuse",
        },
      }),
    );
  }, [hitlFields, handleHitlDecision]);

  if (parsed == null) {
    return (
      <div className="mcp-renderer mcp-renderer--error" role="alert">
        Unable to load MCP content.
      </div>
    );
  }

  const p = parsed as Record<string, unknown>;
  // Treat as file-upload when scenario is explicitly "file_upload".
  // tool_name is dynamic (any tool can request a file upload) so we don't hardcode it.
  const isFileUploadScenario = (p.scenario as string | undefined) === "file_upload";

  // When a file_upload HITL arrives, broadcast the HITL metadata to ChatPanel
  // so the + button file picker can POST the file to the HITL upload endpoint.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    if (!isFileUploadScenario) return;
    window.dispatchEvent(
      new CustomEvent("hitl-file-upload-request", {
        detail: {
          workflow_id: p.workflow_id as string | undefined,
          request_id:  p.request_id  as string | undefined,
          step_id:     p.step_id     as string | undefined,
          tool_name:   p.tool_name   as string | undefined,
          scenario:    (p.scenario   as string | undefined) ?? "file_upload",
        },
      }),
    );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // fire once on mount

  // Intercept file_upload scenario — prompt the user to use the + button.
  if (isFileUploadScenario) {
    return (
      <div className="mcp-form">
        <div className="mcp-form__description">
          Use the <strong>+</strong> button below to attach and upload your file.
        </div>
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
            onButtonSelect={handleButtonSelect}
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
            onButtonSelect={handleButtonSelect}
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
