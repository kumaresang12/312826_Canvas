import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import { API_BASE_URL } from "../api/session-api";
import type { MetadataDetectionState } from "../llm-form-engine/streamMetadataDetector";
import { resetMetadataDetector } from "../llm-form-engine/streamMetadataDetector";

import type { ChatMessage, MessagePart, SessionData } from "./sessionTypes";
import type { SSEMessage } from "./useSSE";

/**
 * Window event dispatched when the upload endpoint returns a 409 guardrails
 * confirmation (confidential doc, context-switch, or mixed batch).
 * ChatPanel listens for this and renders a confirmation card.
 */
export const GUARDRAILS_UPLOAD_CONFIRMATION_EVENT =
  "guardrails-upload-confirmation";

export interface GuardrailsUploadConfirmationDetail {
  confirmationCode: string;
  confirmationType: string;
  message: string;
  softBlockedFiles: string[];
  hardBlockedFiles: string[];
  allowedFiles: string[];
  canProceedPartially: boolean;
  originalMessage: string;
  actions: string[];
  files: File[];
}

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
  failUploadStream: () => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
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
    for (const file of files) {
      formData.append("files", file);
    }
    const params = new URLSearchParams();
    params.set("chat_id", chatSessionIdParam);
    if (projectIdParam) params.set("project_id", projectIdParam);
    if (message) params.set("message", message);
    if (askMode) params.set("ask_mode", "true");
    if (model) params.set("model", model);
    if (confirmations?.guardrailsConfirmed) params.set("guardrails_confirmed", "true");
    if (confirmations?.confidentialConfirmed) params.set("confidential_confirmed", "true");
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      credentials: "include",
    });

    if (!res.ok) {
      if (res.status === 409) {
        // Guardrails batch confirmation required
        try {
          const body = await res.clone().json() as {
            detail?: {
              code?: string;
              confirmation_type?: string;
              message?: string;
              soft_blocked_files?: string[];
              hard_blocked_files?: string[];
              allowed_files?: string[];
              can_proceed_partially?: boolean;
              original_message?: string;
              actions?: string[];
            };
          };
          const detail = body.detail ?? {};
          window.dispatchEvent(
            new CustomEvent<GuardrailsUploadConfirmationDetail>(
              GUARDRAILS_UPLOAD_CONFIRMATION_EVENT,
              {
                detail: {
                  confirmationCode: detail.code ?? "batch_confirmation_required",
                  confirmationType: detail.confirmation_type ?? "batch_mixed",
                  message: detail.message ?? "Some documents require confirmation before uploading.",
                  softBlockedFiles: detail.soft_blocked_files ?? [],
                  hardBlockedFiles: detail.hard_blocked_files ?? [],
                  allowedFiles: detail.allowed_files ?? [],
                  canProceedPartially: detail.can_proceed_partially ?? false,
                  originalMessage: detail.original_message ?? message ?? "",
                  actions: detail.actions ?? ["confirm", "cancel"],
                  files,
                },
              },
            ),
          );
          failUploadStream();
          return;
        } catch {
          // fall through to generic error
        }
      }
      if (res.status === 400) {
        // Hard block — show policy rejection in the streaming bubble
        try {
          const body = await res.clone().json() as { detail?: { message?: string; blocked_files?: string[]; category?: string; reason?: string } };
          const detail = body.detail ?? {};
          const blockedList = (detail.blocked_files ?? []).join(", ");
          const errMsg = detail.message ?? "One or more documents were blocked by policy.";
          let displayMsg = blockedList ? `${errMsg}\n\nBlocked files: ${blockedList}` : errMsg;
          if (detail.category) displayMsg += `\n\n**Blocked Category:** ${detail.category}`;
          if (detail.reason) displayMsg += `\n\n**Reason:** ${detail.reason}`;
          setSession((prev) => {
            if (!prev) return prev;
            const updated = [...prev.messages];
            const msgId = streamingMessageIdRef.current;
            if (msgId) {
              const idx = updated.findIndex((m) => m.id === msgId);
              if (idx !== -1) {
                updated[idx] = { ...updated[idx], isStreaming: false, isFinal: true, content: displayMsg };
              }
            }
            return { ...prev, messages: updated };
          });
          failUploadStream();
          return;
        } catch {
          // fall through to generic error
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

  function failUploadStream(): void {
    setActiveStreams((prev) => Math.max(0, prev - 1));
    const messageId = streamingMessageIdRef.current;
    streamingMessageIdRef.current = null;
    setIsUploadStreaming(false);
    setSession((prev) => {
      if (!prev) return prev;
      const updated = [...prev.messages];

      // Clear the "Capturing..." state on the last user message with uploading files.
      const lastUserIdx = [...updated].reverse().findIndex(
        (m) => m.role === "user" && m.fileUploads?.some((f) => f.uploading),
      );
      if (lastUserIdx !== -1) {
        const realIdx = updated.length - 1 - lastUserIdx;
        updated[realIdx] = {
          ...updated[realIdx],
          fileUploads: updated[realIdx].fileUploads?.map((f) =>
            f.uploading ? { ...f, uploading: false } : f,
          ),
        };
      }

      if (messageId) {
        const idx = updated.findIndex((m) => m.id === messageId);
        if (idx !== -1) {
          updated[idx] = {
            ...updated[idx],
            isStreaming: false,
            isFinal: true,
            content: updated[idx].content?.trim()
              ? updated[idx].content
              : "File upload failed.",
          };
        }
      }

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
