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
  startUploadStream: (seed?: {
    mode?: "Ask" | "Build";
    model?: string;
  }) => void;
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
  ) => Promise<void>;
  failUploadStream: (errorMessage?: string) => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
}

type UploadConfirmationCode =
  | "context_switch_confirmation_required"
  | "confidential_confirmation_required";

type UploadConfirmationPayload = {
  warningMessage: string;
  originalMessage: string;
  reason: string;
  confirmationCode: UploadConfirmationCode;
};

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

  function startUploadStream(seed?: {
    mode?: "Ask" | "Build";
    model?: string;
  }): void {
    setActiveStreams((prev) => prev + 1);
    const assistantMessageId = `assistant-${Date.now()}`;
    const assistantMessage: ChatMessage = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
      parts: [],
      timestamp: new Date(),
      isStreaming: true,
      reasoningThread: [
        {
          subject: "Source",
          content: "",
          kind: "journey_source",
          mode: seed?.mode,
          model: seed?.model,
          links: [],
        },
      ],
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
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
      // Parse policy + confirmation errors from backend.
      try {
        const errorData = (await res.json()) as Record<string, unknown>;
        const detail =
          errorData &&
          typeof errorData.detail === "object" &&
          errorData.detail !== null
            ? (errorData.detail as Record<string, unknown>)
            : errorData;
        const code = typeof detail.code === "string" ? detail.code : "";

        if (code === "policy_reject") {
          const category = (detail.category as string) || "Unknown Policy";
          const filename = (detail.filename as string) || "uploaded file";
          const rule = ((detail.rule as string) || "").trim();
          const reason = ((detail.reason as string) || "").trim();
          const baseMessage = ((detail.message as string) || "") ||
            "Canvas safety policy. Please rephrase or contact your administrator.";
          // Backend already concatenates Category + Reason into `message`,
          // but fall back to building the suffix here when only the raw
          // fields are available (older backend versions).
          const hasCategoryInMessage = baseMessage.includes("Blocked Category");
          const hasRuleInMessage = baseMessage.includes("Failed Rule:");
          const hasReasonInMessage = baseMessage.includes("Reason:");
          let composed = baseMessage;
          if (!hasCategoryInMessage) {
            composed += `\n\nBlocked Category: ${category}`;
          }
          if (rule && !hasRuleInMessage) {
            composed += `\nFailed Rule: ${rule}`;
          }
          if (reason && !hasReasonInMessage) {
            composed += `\nReason: ${reason}`;
          }
          throw new Error(`File upload blocked (${filename}):\n\n${composed}`);
        }

        if (
          code === "context_switch_confirmation_required" ||
          code === "confidential_confirmation_required" ||
          res.status === 409
        ) {
          const confirmationCode: UploadConfirmationCode =
            code === "confidential_confirmation_required"
              ? "confidential_confirmation_required"
              : "context_switch_confirmation_required";
          const err = new Error("Confirmation required");
          (
            err as Error & {
              contextSwitchConfirmation?: UploadConfirmationPayload;
            }
          ).contextSwitchConfirmation = {
            warningMessage:
              ((detail.message as string) || "") ||
              (confirmationCode === "confidential_confirmation_required"
                ? "This document is marked as confidential. Do you want to proceed?"
                : "This looks like a context switch. Proceeding may ignore previous context."),
            originalMessage:
              ((detail.original_message as string) || "") || message || "",
            reason: ((detail.reason as string) || "") || "",
            confirmationCode,
          };
          throw err;
        }
      } catch (parseError) {
        if (
          parseError instanceof Error &&
          (parseError.message.startsWith("File upload blocked") ||
            parseError.message.startsWith("Confirmation required"))
        ) {
          throw parseError;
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

  function failUploadStream(errorMessage?: string): void {
    setActiveStreams((prev) => Math.max(0, prev - 1));
    const messageId = streamingMessageIdRef.current;
    streamingMessageIdRef.current = null;
    setIsUploadStreaming(false);
    if (!messageId) return;
    setSession((prev) => {
      if (!prev) return prev;
      const idx = prev.messages.findIndex((m) => m.id === messageId);
      if (idx === -1) return prev;
      const updated = [...prev.messages];
      updated[idx] = {
        ...updated[idx],
        isStreaming: false,
        isFinal: true,
        content: updated[idx].content?.trim()
          ? updated[idx].content
          : errorMessage || "File upload failed.",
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
    appendPPTArtifactMessage,
  };
}
