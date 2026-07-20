import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import { API_BASE_URL } from "../api/session-api";
import { parseAndThrowApiError } from "../errors";
import type { MetadataDetectionState } from "../llm-form-engine/streamMetadataDetector";
import { resetMetadataDetector } from "../llm-form-engine/streamMetadataDetector";
import { resolveChatModelForSession } from "../utils/resolveChatModel";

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
    params.set(
      "model",
      resolveChatModelForSession(chatSessionIdParam, model),
    );
    const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
    const res = await fetch(url, {
      method: "POST",
      body: formData,
      credentials: "include",
    });
    if (!res.ok) {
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
