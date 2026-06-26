import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import { API_BASE_URL } from "../api/session-api";
import type { MetadataDetectionState } from "../llm-form-engine/streamMetadataDetector";
import { resetMetadataDetector } from "../llm-form-engine/streamMetadataDetector";

import type { ChatMessage, MessagePart, SessionData } from "./sessionTypes";
import type { SSEMessage } from "./useSSE";

/**
 * Context passed to createSessionUploadActions. Contains refs and setters
 * needed for file upload and upload-stream handling.
 */
export interface SessionUploadContext {
  setSession: Dispatch<SetStateAction<SessionData | null>>;
  setActiveStreams: Dispatch<SetStateAction<number>>;
  setIsUploadStreaming: Dispatch<SetStateAction<boolean>>;
  streamingMessageIdRef: MutableRefObject<string | null>;
  storeSessionData: (sessionId: string, data: SessionData) => void;
  /** Ref so processSSEMessage can be updated without recreating upload actions */
  processSSEMessageRef: MutableRefObject<(event: SSEMessage) => void>;
  // For startUploadStream (prepare for SSE from upload response)
  streamingBufferRef: MutableRefObject<string>;
  streamingContentRef: MutableRefObject<string>;
  streamingPartsRef: MutableRefObject<MessagePart[]>;
  metadataDetectorRef: MutableRefObject<MetadataDetectionState | null>;
  isInsideJsonBlockRef: MutableRefObject<boolean>;
  streamEndedRef: MutableRefObject<boolean>;
  typingQueueRef: MutableRefObject<string[]>;
  isTypingRef: MutableRefObject<boolean>;
}

export interface SessionUploadActions {
  addFileUploadMessages: (
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ) => void;
  startUploadStream: () => void;
  clearUploadStreaming: () => void;
  /**
   * Upload one or more files in a single multipart/form-data request.
   * The backend processes the batch as a single ingestion and streams a
   * unified SSE response (one ``upload_complete`` event per file followed
   * by the IH chat completion).
   */
  uploadFiles: (
    files: File[],
    chatSessionIdParam: string,
    projectIdParam?: string,
    message?: string,
    askMode?: boolean,
    model?: string,
    confirmations?: {
      guardrailsConfirmed?: boolean;
      confidentialConfirmed?: boolean;
    },
  ) => Promise<void>;
  failUploadStream: (errorMessage?: string) => void;
  /**
   * Discard the empty streaming assistant bubble created by
   * ``startUploadStream`` without writing any failure text. Used when an
   * upload returns a 409 confirmation — the user-facing warning card is
   * surfaced separately by ChatPanel, so the streaming bubble would just
   * be visual noise.
   */
  discardUploadStreamingBubble: () => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
}

/**
 * Window event dispatched by ``uploadFiles`` when the artifact upload
 * endpoint returns a 409 confidential / context-switch confirmation. The
 * ChatPanel listens for this and renders the existing two-button warning
 * card. Kept as a window CustomEvent (rather than a callback) because the
 * Home-bootstrap upload runs from ``useSession`` which doesn't have direct
 * access to ChatPanel's warning-state setter.
 */
export const GUARDRAILS_UPLOAD_CONFIRMATION_EVENT =
  "guardrails-upload-confirmation";

export interface GuardrailsUploadConfirmationDetail {
  confirmationCode:
    | "confidential_confirmation_required"
    | "context_switch_confirmation_required";
  rule?: string;
  reason: string;
  message: string;
  filename: string;
  originalMessage: string;
  actions: string[];
  files: File[];
}

function getArtifactTypeFromFileName(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (!ext) return "file";
  if (ext === "ppt" || ext === "pptx") return "ppt";
  if (ext === "doc" || ext === "docx") return "docx";
  if (ext === "pdf") return "pdf";
  if (ext === "xls" || ext === "xlsx") return "xlsx";
  return ext;
}

export function createSessionUploadActions(
  ctx: SessionUploadContext,
): SessionUploadActions {
  const {
    setSession,
    setActiveStreams,
    setIsUploadStreaming,
    streamingMessageIdRef,
    storeSessionData: storeData,
    processSSEMessageRef,
    streamingBufferRef,
    streamingContentRef,
    streamingPartsRef,
    metadataDetectorRef,
    isInsideJsonBlockRef,
    streamEndedRef,
    typingQueueRef,
    isTypingRef,
  } = ctx;

  function addFileUploadMessages(
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ): void {
    const fileUploads = files.map((f) => ({
      fileName: f.name,
      uploading: true,
      objectPath: undefined as string | undefined,
    }));
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: content ?? "",
      fileUploads,
      timestamp: new Date(),
      isInitialCombined: isInitialCombined ?? false,
    };
    setSession((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        messages: [...prev.messages, userMessage],
      };
      storeData(updated.sessionId, updated);
      return updated;
    });
  }

  function startUploadStream(): void {
    setActiveStreams((prev) => prev + 1);
    const assistantMessageId = `assistant-${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
      parts: [],
      timestamp: new Date(),
      isStreaming: true,
    };
    streamingBufferRef.current = "";
    streamingContentRef.current = "";
    streamingPartsRef.current = [];
    if (metadataDetectorRef.current) {
      resetMetadataDetector(metadataDetectorRef.current);
      metadataDetectorRef.current = null;
    }
    isInsideJsonBlockRef.current = false;
    streamEndedRef.current = false;
    streamingMessageIdRef.current = assistantMessageId;
    typingQueueRef.current = [];
    isTypingRef.current = false;
    setIsUploadStreaming(true);
    setSession((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        messages: [...prev.messages, assistantMessage],
      };
      storeData(updated.sessionId, updated);
      return updated;
    });
  }

  function clearUploadStreaming(): void {
    setActiveStreams((prev) => Math.max(0, prev - 1));
    setIsUploadStreaming(false);
  }

  async function uploadFiles(
    files: File[],
    chatSessionIdParam: string,
    projectIdParam?: string,
    message?: string,
    askMode?: boolean,
    model?: string,
    confirmations?: {
      guardrailsConfirmed?: boolean;
      confidentialConfirmed?: boolean;
    },
  ): Promise<void> {
    if (files.length === 0) return;
    const formData = new FormData();
    // Backend expects repeated "files" parts; one per file in the batch.
    for (const file of files) {
      formData.append("files", file);
    }
    const params = new URLSearchParams();
    params.set("chat_id", chatSessionIdParam);
    if (projectIdParam) params.set("project_id", projectIdParam);
    if (message) params.set("message", message);
    if (askMode) params.set("ask_mode", "true");
    if (model) params.set("model", model);
    if (confirmations?.guardrailsConfirmed) {
      params.set("guardrails_confirmed", "true");
    }
    if (confirmations?.confidentialConfirmed) {
      params.set("confidential_confirmed", "true");
    }
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      // Surface 409 guardrails confirmations to ChatPanel via a window
      // CustomEvent so the existing two-button warning card renders.
      // Anything else (or a body we can't parse) falls through to the
      // generic "Upload failed: <status>" error.
      if (res.status === 409) {
        try {
          const body = (await res.clone().json()) as {
            detail?: {
              code?: string;
              rule?: string;
              reason?: string;
              message?: string;
              filename?: string;
              original_message?: string;
              actions?: string[];
            };
          };
          const detail = body?.detail;
          const code = detail?.code;
          if (
            code === "confidential_confirmation_required" ||
            code === "context_switch_confirmation_required"
          ) {
            const eventDetail: GuardrailsUploadConfirmationDetail = {
              confirmationCode: code,
              rule: detail?.rule,
              reason: detail?.reason ?? "",
              message: detail?.message ?? "",
              filename: detail?.filename ?? "",
              originalMessage: detail?.original_message ?? "",
              actions:
                Array.isArray(detail?.actions) && detail.actions.length > 0
                  ? detail.actions
                  : ["yes", "no"],
              files,
            };
            window.dispatchEvent(
              new CustomEvent<GuardrailsUploadConfirmationDetail>(
                GUARDRAILS_UPLOAD_CONFIRMATION_EVENT,
                { detail: eventDetail },
              ),
            );
            const confirmationError = new Error(
              "guardrails_confirmation_required",
            ) as Error & { isGuardrailsConfirmation?: boolean };
            confirmationError.isGuardrailsConfirmation = true;
            throw confirmationError;
          }
        } catch (parseErr) {
          if (
            parseErr instanceof Error &&
            (parseErr as Error & { isGuardrailsConfirmation?: boolean })
              .isGuardrailsConfirmation
          ) {
            throw parseErr;
          }
          // body wasn't the expected shape — fall through
        }
      }
      if (res.status === 400) {
        try {
          const body = (await res.clone().json()) as {
            detail?: { code?: string; category?: string; rule?: string; reason?: string; filename?: string; message?: string };
          };
          const detail = body?.detail;
          if (detail?.code === "policy_reject") {
            const category = detail.category ?? "Unknown Policy";
            const filename = detail.filename ?? "uploaded file";
            const rule = (detail.rule ?? "").trim();
            const reason = (detail.reason ?? "").trim();
            const baseText = "Your request was blocked by Canvas safety policy. Please rephrase or contact your administrator.";
            let composed = `**File upload blocked** (${filename}):\n\n${baseText}\n\n**Blocked Category:** ${category}`;
            if (rule) composed += `\n\n**Failed Rule:** ${rule}`;
            if (reason) composed += `\n\n**Reason:** ${reason}`;
            throw new Error(composed);
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message.startsWith("**File upload blocked")) {
            throw parseErr;
          }
        }
      }
      throw new Error(`Upload failed: ${res.status}`);
    }
    if (!res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim() || !line.startsWith("data: ")) continue;
        if (line.trim() === "data: [DONE]") return;
        try {
          const jsonStr = line.slice(6);
          const data = JSON.parse(jsonStr) as SSEMessage;
          processSSEMessageRef.current(data);
        } catch {
          // skip parse errors
        }
      }
    }
  }

  function discardUploadStreamingBubble(): void {
    setActiveStreams((prev) => Math.max(0, prev - 1));
    const messageId = streamingMessageIdRef.current;
    streamingMessageIdRef.current = null;
    setIsUploadStreaming(false);
    if (!messageId) return;
    // Remove the empty streaming bubble entirely so it doesn't linger as
    // a ghost row while the confirmation card is shown.
    setSession((prev) => {
      if (!prev) return prev;
      const idx = prev.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return prev;
      const updated = [...prev.messages];
      updated.splice(idx, 1);
      return { ...prev, messages: updated };
    });
  }

  function failUploadStream(errorMessage?: string): void {
    setActiveStreams((prev) => Math.max(0, prev - 1));
    const messageId = streamingMessageIdRef.current;
    streamingMessageIdRef.current = null;
    setIsUploadStreaming(false);
    if (!messageId) return;
    // Surface the caller's error verbatim so guardrails policy_reject
    // details (category / rule / reason) reach the user instead of a
    // generic "File upload failed." message.
    const failureContent = (errorMessage ?? "").trim() || "File upload failed.";
    setSession((prev) => {
      if (!prev) return prev;
      const idx = prev.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return prev;
      const updated = [...prev.messages];
      updated[idx] = {
        ...updated[idx],
        isStreaming: false,
        isFinal: true,
        content: failureContent,
        parts: [],
      };
      return { ...prev, messages: updated };
    });
  }

  function appendPPTArtifactMessage(presignedUrl: string, key?: string): void {
    const fileName = key
      ? (key.split("/").pop() ?? "")
      : (() => {
          try {
            const pathname = new URL(presignedUrl).pathname;
            const lastSegment = pathname.split("/").pop()?.split("?")[0];
            return lastSegment && lastSegment.length > 0
              ? lastSegment
              : "Generated Artifact";
          } catch {
            return "Generated Artifact";
          }
        })();
    const artifactType = getArtifactTypeFromFileName(fileName);
    const pptMessage: ChatMessage = {
      id: `artifact-${artifactType}-${Date.now()}`,
      role: "assistant",
      type: "artifact",
      artifactType,
      url: presignedUrl,
      fileName,
      content: "",
      timestamp: new Date(),
    };
    setSession((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, messages: [...prev.messages, pptMessage] };
      storeData(updated.sessionId, updated);
      return updated;
    });
  }

  return {
    addFileUploadMessages,
    startUploadStream,
    clearUploadStreaming,
    uploadFiles,
    failUploadStream,
    discardUploadStreamingBubble,
    appendPPTArtifactMessage,
  };
}
