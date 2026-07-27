import React, { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { API_BASE_URL, usePostCustomAssistantMessage } from "../../api/session-api";
import { authFetch } from "../../api/auth-fetch";
import { MarkdownRenderer } from "../../components/chat/MarkdownRenderer";
import { usePostCustomMessage } from "../../contexts/CustomMessageContext";
import { useMcpParser, type McpFieldConfig } from "../hooks/useMcpParser";
import { useMcpValidator } from "../hooks/useMcpValidator";
import { getMcpFieldKey } from "../utils/fieldKey";
import { McpForm } from "./McpForm";
import { McpImageRenderer } from "./McpImageRenderer";
import { McpPrimitiveDispatch } from "./McpPrimitiveDispatch";
import { McpVideoRenderer } from "./McpVideoRenderer";

/** Correlation block injected by the BFF for HITL request MCP UI payloads. */
export interface McpHitlMeta {
  request_id?: string | null;
  workflow_id?: string | null;
  step_id?: string | null;
  step_name?: string | null;
  tool_name?: string | null;
  scenario?: string | null;
  input_type?: string | null;
  responded?: boolean;
}

/** Minimal message shape for MCP_UI: type and stringified JSON content */
export interface McpRendererProps {
  response: { type: "MCP_UI"; content?: string };
  /** Called when user clicks Continue – serialized form data is sent to stream API (same as metadata submit).
   * opts.guardrails_message: user-typed text only for guardrails check ("" = skip guardrails). */
  onConfirmSubmit?: (responseText: string, opts?: { guardrails_message?: string }) => void | Promise<void>;
  /**
   * Called when user clicks Continue on a HITL-flagged inputForm. Receives
   * provided_inputs keyed by each field's `name` (not label) so the BFF can
   * forward the structured payload to IH `/input`. Falls back to
   * `onConfirmSubmit` when not provided.
   */
  onHitlSubmit?: (
    providedInputs: Record<string, unknown>,
    hitl: McpHitlMeta,
  ) => void | Promise<void>;
  /** PPT tool invocation props – mirrors DynamicFormRenderer generate-ppt flow */
  chatSessionId?: string;
  projectId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  onAddUserMessageOnly?: (content: string) => void;
  onAddAssistantMessageOnly?: (content: string) => void;
  initialValues?: Record<string, unknown>;
}

/**
 * Stable non-cryptographic hash (djb2 variant) of a string → base-36 number.
 * Used to generate a content-based sessionStorage key that survives page refreshes:
 * live MCP messages use a timestamp-based id, history-hydrated ones use a backend id —
 * but the JSON content is identical in both cases.
 */
function contentHash(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (((h << 5) + h) ^ str.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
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

/** Extract free-text typed by the user (text/password fields only) for guardrails check.
 * Returns "" when there are no user-typed fields — signals "skip guardrails". */
function extractUserTypedText(
  formData: Record<string, unknown>,
  fields: McpFieldConfig[] | undefined,
): string {
  if (!fields) return "";
  const lines: string[] = [];
  for (const field of fields) {
    if (field.type !== "text" && field.type !== "password") continue;
    const key = getMcpFieldKey(field);
    const value = formData[key];
    if (typeof value === "string" && value.trim()) {
      lines.push(value.trim());
    }
  }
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
  onHitlSubmit,
  chatSessionId,
  projectId,
  onAppendPPTArtifact: _onAppendPPTArtifact,
  onGeneratePPTFailed: _onGeneratePPTFailed,
  onAddUserMessageOnly,
  onAddAssistantMessageOnly,
  initialValues,
}) => {
  const { t } = useTranslation('mcp');
  const parsed = useMcpParser(response.content);
  const { validate, fieldErrors } = useMcpValidator(parsed);
  const formDataRef = useRef<Record<string, unknown>>({});
  const [showContinueButton, setShowContinueButton] = useState(false);
  const postCustomMessage = usePostCustomMessage();
  const postCustomAssistantMessage = usePostCustomAssistantMessage();

  // Key by content hash so it's stable across refreshes:
  // live MCP messages use `mcp-${Date.now()}` as id; history-hydrated ones use
  // `${message_id}-mcp` — they never match.  The JSON content is identical in both
  // cases, so hash(content) gives a consistent storage slot.
  const persistKey =
    chatSessionId && response.content
      ? `mcp-form-${chatSessionId}-${contentHash(response.content)}`
      : undefined;

  const handleFormDataChange = useCallback(
    (formData: Record<string, unknown>, isUserChange: boolean) => {
      // Always keep the ref in sync so submit uses the latest values (including hydrated ones).
      formDataRef.current = formData;
      // Only reveal the Continue button when the user actively changes a field.
      // Hydrated (restored) values alone must not show it.
      if (isUserChange) {
        setShowContinueButton(hasFormValues(formData));
      }
    },
    [],
  );

  const handleConfirmDetails = useCallback(() => {
    const isValid = validate(formDataRef.current);
    if (!isValid) return; // block submission – inline errors are now shown

    // HITL-flagged forms send structured provided_inputs keyed by `field.name`
    // (not label) so the BFF can forward to IH /input verbatim.
    const hitlMeta =
      parsed && typeof (parsed as Record<string, unknown>)._hitl === "object"
        ? ((parsed as Record<string, unknown>)._hitl as McpHitlMeta)
        : null;

    if (hitlMeta && onHitlSubmit && Array.isArray(parsed?.fields)) {
      const providedInputs: Record<string, unknown> = {};
      for (const field of parsed.fields) {
        const name = typeof field.name === "string" ? field.name.trim() : "";
        if (!name) continue;
        const key = getMcpFieldKey(field);
        const value = formDataRef.current[key];
        if (value === undefined || value === null) continue;
        if (Array.isArray(value) && value.length === 0) continue;
        if (typeof value === "string" && value.trim() === "") continue;
        providedInputs[name] = value;
      }
      void Promise.resolve(onHitlSubmit(providedInputs, hitlMeta));
      return;
    }

    const responseText = serializeFormDataToResponse(formDataRef.current);
    if (onConfirmSubmit && responseText.trim()) {
      const guardrails_message = extractUserTypedText(formDataRef.current, parsed?.fields);
      void Promise.resolve(onConfirmSubmit(responseText, { guardrails_message }));
    }
  }, [onConfirmSubmit, onHitlSubmit, parsed, validate]);

  /** Handles "No, Thanks" (action=refresh): sends to stream so the AI responds */
  const handleNoThanks = useCallback(
    (value: string) => {
      const messageText = value.trim() || t('button?.noThanks');
      if (onConfirmSubmit) {
        void Promise.resolve(onConfirmSubmit(messageText));
      } else {
        void postCustomMessage(messageText, { addToChat: true });
      }
    },
    [onConfirmSubmit, postCustomMessage, t],
  );

  const INVOKE_TOOL_ACK_MESSAGE =
    "We've received your request for the document. Once it's ready, you can find it in the notification tray - just stay with us in conversation-history";

  /** Calls generalized /v1/tools/invoke — fire and forget, no loader shown */
  const handleInvokeTool = useCallback((toolName?: string, label?: string) => {
    if (!chatSessionId) return;

    if (label) {
      onAddUserMessageOnly?.(label);
      void postCustomMessage(label, { addToChat: false });
    }

    const params = new URLSearchParams();
    params.set("tool_name", toolName ?? "generate-ppt");
    params.set("chat_id", chatSessionId);
    if (projectId) params.set("project_id", projectId);
    const url = `${API_BASE_URL}/v1/tools/invoke?${params.toString()}`;
    void authFetch(url, { method: "POST" });

    onAddAssistantMessageOnly?.(INVOKE_TOOL_ACK_MESSAGE);
    void postCustomAssistantMessage(chatSessionId, INVOKE_TOOL_ACK_MESSAGE).catch(() => {
      // best-effort persistence — UI already shows the message
    });
  }, [
    chatSessionId,
    projectId,
    onAddUserMessageOnly,
    onAddAssistantMessageOnly,
    postCustomAssistantMessage,
  ]);

  if (parsed == null) {
    return (
      <div className="mcp-renderer mcp-renderer--error" role="alert">
        {t('renderer?.loadError')}
      </div>
    );
  }

  const uiKind = parsed.uiKind;
  const isInputForm = uiKind === "inputForm";
  const isButtonOnly = uiKind === "button";
  const isMarkdownForm = uiKind === "mdRenderer";
  const isVideoRenderer = uiKind === "videoRenderer";
  const isImageRenderer = uiKind === "imageRenderer";

  if (isVideoRenderer) {
    const videos =
      (parsed as { videos?: Array<{ heading?: string; url: string }> })
        .videos ?? [];
    return (
      <McpVideoRenderer
        title={parsed.title as string | undefined}
        videos={videos}
      />
    );
  }

  if (isImageRenderer) {
    const images =
      (
        parsed as {
          images?: Array<{ heading?: string; url: string; alt?: string }>;
        }
      ).images ?? [];
    return (
      <McpImageRenderer
        title={parsed.title as string | undefined}
        images={images}
      />
    );
  }

  if (isMarkdownForm) {
    const markdown = (parsed as { markdown?: string }).markdown ?? "";
    return (
      <div className="mcp-markdown-form">
        <MarkdownRenderer content={markdown} />
      </div>
    );
  }

  if (isInputForm || isButtonOnly) {
    return (
      <div className="mcp-form">
        {isButtonOnly && typeof parsed.title === "string" && parsed.title && (
          <p className="mcp-form__message">{parsed.title}</p>
        )}
        <McpForm
          config={{ fields: parsed.fields }}
          onFormDataChange={handleFormDataChange}
          onButtonInvoke={(toolName, label) =>
            void handleInvokeTool(toolName, label)
          }
          onButtonRefresh={handleNoThanks}
          fieldErrors={fieldErrors}
          persistKey={persistKey}
          initialValues={initialValues}
        />
        {isInputForm && showContinueButton && (
          <button
            type="button"
            className="mcp-form__continue-btn"
            onClick={handleConfirmDetails}
          >
            {t('renderer?.continue')}
          </button>
        )}
      </div>
    );
  }

  // Canvas primitives can also appear inline in chat (e.g. quickActions
  // suggestions, or a small inline recordView). Dispatch through the
  // primitive renderer for those.
  if (
    uiKind === "recordView" ||
    uiKind === "table" ||
    uiKind === "keyValueGrid" ||
    uiKind === "composite" ||
    uiKind === "quickActions" ||
    uiKind === "amsticketdetails"
  ) {
    return (
      <div className="mcp-primitive">
        <McpPrimitiveDispatch payload={parsed} initialValues={initialValues} />
      </div>
    );
  }

  return (
    <div className="mcp-renderer mcp-renderer--fallback">
      {t('renderer?.unsupportedType', { type: String(uiKind ?? "unknown") })}
    </div>
  );
};
