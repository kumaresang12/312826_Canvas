import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import { API_BASE_URL } from "../api/session-api";
import { parseAndThrowApiError } from "../errors";
import { applyLocaleHeaders } from "../i18n/requestLocale";
import type { MetadataDetectionState } from "../llm-form-engine/streamMetadataDetector";
import { resetMetadataDetector } from "../llm-form-engine/streamMetadataDetector";
import { resolveChatModelForSession } from "../utils/resolveChatModel";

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
  /** Per-document confirmation message from the guardrails classifier (more specific than `message`) */
  confirmationMessage?: string;
  /** Per-document reason from the guardrails classifier (e.g. which confidentiality marker was found) */
  reason?: string;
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
  failUploadStream: (overrideContent?: string) => void;
  /** Silently remove the empty streaming bubble after a 409 (no "File upload failed." text). */
  discardUploadStreamingBubble: () => void;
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
    params.set(
      "model",
      resolveChatModelForSession(chatSessionIdParam, model),
    );
    if (confirmations?.guardrailsConfirmed) params.set("guardrails_confirmed", "true");
    if (confirmations?.confidentialConfirmed) params.set("confidential_confirmed", "true");
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
    const headers = new Headers();
    applyLocaleHeaders(headers);
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      credentials: "include",
      headers,
    });

    if (!res.ok) {
      if (res.status === 409) {
        // Guardrails batch confirmation required — dispatch the window event so
        // ChatPanel can render the confirmation card, then throw a typed error so
        // useSession.ts's catch block calls discardUploadStreamingBubble() instead
        // of failUploadStream() (which would show "File upload failed.").
        try {
          const body = await res.clone().json() as {
            detail?: {
              code?: string;
              confirmation_type?: string;
              message?: string;
              confirmation_message?: string;
              reason?: string;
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
                  confirmationMessage: detail.confirmation_message,
                  reason: detail.reason,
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
          const confirmErr = Object.assign(
            new Error("Guardrails confirmation required"),
            { isGuardrailsConfirmation: true },
          );
          throw confirmErr;
        } catch (innerErr) {
          // Re-throw our typed error; swallow JSON parse failures (fall through to 400 handler)
          if ((innerErr as { isGuardrailsConfirmation?: boolean })?.isGuardrailsConfirmation) {
            throw innerErr;
          }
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
          // Set the rejection message directly, then clear the ref so
          // failUploadStream won't overwrite it with "File upload failed.".
          // failUploadStream still runs to clean up fileUploads / stream state.
          const msgId = streamingMessageIdRef.current;
          streamingMessageIdRef.current = null;
          setSession((prev) => {
            if (!prev) return prev;
            const updated = [...prev.messages];
            if (msgId) {
              const idx = updated.findIndex((m) => m.id === msgId);
              if (idx !== -1) {
                updated[idx] = { ...updated[idx], isStreaming: false, isFinal: true, content: displayMsg };
              }
            }
            // Also clear the uploading spinner on the user message.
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
            return { ...prev, messages: updated };
          });
          // failUploadStream will skip the assistant message (ref is null)
          // but still decrements activeStreams and clears isUploadStreaming.
          failUploadStream();
          return;
        } catch {
          // fall through to generic error
        }
      }
      await parseAndThrowApiError(res);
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
          if (data.type === "guardrails_partial_block") {
            const payload = data as unknown as { blocked_files?: Array<{ file_name: string; reason?: string }> };
            const blockedFiles = payload.blocked_files ?? [];
            if (blockedFiles.length > 0) {
              const fileList = blockedFiles
                .map((f) => `• **${f.file_name}**${f.reason ? ` — ${f.reason}` : ""}`)
                .join("\n");
              const warningText =
                `⚠️ The following file(s) were blocked by policy and not uploaded:\n${fileList}\n\n` +
                "The allowed file(s) have been processed normally.";
              setSession((prev) => {
                if (!prev) return prev;
                const streamingId = streamingMessageIdRef.current;
                const idx = streamingId
                  ? prev.messages.findIndex((m) => m.id === streamingId)
                  : -1;
                const warningMessage: ChatMessage = {
                  id: `guardrails-partial-block-${Date.now()}`,
                  role: "assistant",
                  content: warningText,
                  timestamp: new Date(),
                  isStreaming: false,
                  isFinal: true,
                };
                const updated = [...prev.messages];
                if (idx !== -1) {
                  updated.splice(idx, 0, warningMessage);
                } else {
                  updated.push(warningMessage);
                }
                return { ...prev, messages: updated };
              });
            }
            continue;
          }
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
    setSession((prev) => {
      if (!prev) return prev;
      const updated = [...prev.messages];
      // Clear uploading badge on last user message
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
      // Remove the empty streaming bubble entirely
      if (messageId) {
        const idx = updated.findIndex((m) => m.id === messageId);
        if (idx !== -1 && !updated[idx].content?.trim()) {
          updated.splice(idx, 1);
        } else if (idx !== -1) {
          updated[idx] = { ...updated[idx], isStreaming: false, isFinal: true };
        }
      }
      return { ...prev, messages: updated };
    });
  }

  function failUploadStream(overrideContent?: string): void {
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
            content: overrideContent ?? (updated[idx].content?.trim()
              ? updated[idx].content
              : "File upload failed."),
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
    discardUploadStreamingBubble,
    appendPPTArtifactMessage,
  };
}
