import React, { useCallback, useRef, useState } from "react";

import { API_BASE_URL } from "../../api/session-api";
import { getAccessToken } from "../../auth/authUtils";
import { usePostCustomMessage } from "../../contexts/CustomMessageContext";
import {
  emitAssistantThinkingStart,
  emitAssistantThinkingStop,
} from "../../events/chatEvents";
import { useMcpParser, type McpParsedContent } from "../hooks/useMcpParser";
import { useMcpValidator } from "../hooks/useMcpValidator";
import { McpForm } from "./McpForm";
import type { McpButtonConfig } from "./McpButton";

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

/** Serialize MCP form data to plain text (same style as metadata: "Label: value" per line) for stream API */
function serializeFormDataToResponse(
  formData: Record<string, unknown>,
): string {
  const lines: string[] = [];
  Object.entries(formData).forEach(([label, value]) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value) && value.length > 0) {
      lines.push(`${label}: ${(value as string[]).join(", ")}`);
    } else if (typeof value === "string" && value.trim()) {
      lines.push(`${label}: ${value.trim()}`);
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
    const isValid = validate(formDataRef.current);
    if (!isValid) return; // block submission – inline errors are now shown
    const responseText = serializeFormDataToResponse(formDataRef.current);
    // If this MCP payload is correlated to a HITL request, POST the form
    // back to the backend `/v1/hitl/response` endpoint so Integration Hub
    // receives the correlated reply. Otherwise fall back to onConfirmSubmit.
    const reqId = getRequestIdFromParsed(parsed as McpParsedContent | null);
    if (reqId && responseText.trim()) {
      const token = getAccessToken();
      if (!token) return;
      emitAssistantThinkingStart(chatSessionId as string);
      (async () => {
        try {
          const body = { request_id: reqId, response: { action: responseText } };
          const url = `${API_BASE_URL}/v1/hitl/response`;
          await fetch(url, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
        } catch (e) {
          console.error("Failed to POST HITL form response", e);
        } finally {
          emitAssistantThinkingStop(chatSessionId as string);
        }
      })();
      return;
    }

    if (onConfirmSubmit && responseText.trim()) {
      void Promise.resolve(onConfirmSubmit(responseText));
    }
  }, [onConfirmSubmit, validate]);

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
  const handleInvokeTool = useCallback(async (toolName?: string) => {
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
  }, [
    chatSessionId,
    projectId,
    onAppendPPTArtifact,
    onGeneratePPTFailed,
    onAddUserMessageOnly,
  ]);

  /** Extract request_id from parsed MCP payload if present. */
  const getRequestIdFromParsed = (p: McpParsedContent | null): string | undefined => {
    if (!p || typeof p !== "object") return undefined;
    if (typeof (p as Record<string, unknown>)["request_id"] === "string") return (p as Record<string, unknown>)["request_id"] as string;
    if (typeof (p as Record<string, unknown>)["requestId"] === "string") return (p as Record<string, unknown>)["requestId"] as string;
    if (typeof (p as Record<string, unknown>)["request"] === "string") return (p as Record<string, unknown>)["request"] as string;
    if (Array.isArray(p.fields)) {
      for (const f of p.fields) {
        if (!f || typeof f !== "object") continue;
        const name = (f as Record<string, unknown>).name as string | undefined;
        const label = (f as Record<string, unknown>).label as string | undefined;
        if (name === "request_id" || label === "request_id") {
          const v = (f as Record<string, unknown>).value ?? (f as Record<string, unknown>).default ?? (f as Record<string, unknown>).placeholder ?? name;
          if (typeof v === "string") return v;
        }
      }
    }
    return undefined;
  };

  /** Sends a HITL response to the backend `/v1/hitl/response` endpoint. */
  const handleInvokeHitl = useCallback(async (btn?: McpButtonConfig) => {
    if (!chatSessionId) return;
    const token = getAccessToken();
    if (!token) return;

    emitAssistantThinkingStart(chatSessionId);
    try {
      let requestId: string | undefined;
      if (btn && typeof btn === "object") {
        const b = btn as Record<string, unknown>;
        if (typeof b.request_id === "string") requestId = b.request_id as string;
        else if (typeof b.requestId === "string") requestId = b.requestId as string;
        else if (typeof b.request === "string") requestId = b.request as string;
      }
      if (!requestId) requestId = getRequestIdFromParsed(parsed as McpParsedContent | null);

      let actionValue = "confirm";
      if (btn && typeof btn === "object") {
        const b = btn as Record<string, unknown>;
        const v = b.value ?? b.Value ?? b.label;
        if (typeof v === "string" && v.trim()) actionValue = v;
        else if (Array.isArray(v) && v.length > 0 && typeof v[0] === "string") actionValue = v[0];
      }

      const body = requestId ? { request_id: requestId, response: { action: actionValue } } : { response: { action: actionValue } };

      const url = `${API_BASE_URL}/v1/hitl/response`;
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        console.error("HITL response forward failed", res.status);
      }
    } catch (e) {
      console.error("HITL invoke error", e);
    } finally {
      emitAssistantThinkingStop(chatSessionId);
    }
  }, [chatSessionId, parsed]);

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

  if (isInputForm || isButtonOnly) {
    return (
      <div className="mcp-form">
        <McpForm
          config={{ fields: parsed.fields }}
          onFormDataChange={handleFormDataChange}
          onButtonInvoke={(toolName) => void handleInvokeTool(toolName)}
          onButtonRefresh={handleNoThanks}
          onButtonHitl={(btn) => void handleInvokeHitl(btn)}
          fieldErrors={fieldErrors}
        />
        {isInputForm && showContinueButton && (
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
