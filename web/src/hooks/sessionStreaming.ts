import type { Dispatch, MutableRefObject, SetStateAction } from "react";

import {
  createMetadataDetector,
  processStreamChunk,
  resetMetadataDetector,
  type MetadataDetectionState,
} from "../llm-form-engine/streamMetadataDetector";
import { useFlowKindStore } from "../stores/useFlowKindStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { processStreamedJSON } from "../utils/streamDecoder";

import {
  ensureChunkFormattingForMarkdown,
  extractConversationTitleValues,
  stripConversationTitleFields,
} from "./sessionHelpers";
import type {
  ChatMessage,
  MessagePart,
  SessionData,
  StepItem,
} from "./sessionTypes";
import type { SSEMessage } from "./useSSE";

/** Payload for updating the last user message's file upload bubble (upload_complete) */
export interface UpdateLastUploadingFileMessagePayload {
  uploading: boolean;
  objectPath?: string;
  minioBucketName?: string;
  documentPath?: string;
  fileName: string;
}

/**
 * Context for createHandleSSEComplete. Contains refs and setters needed to
 * finalize stream (first-stream chunk processing, final message update, clear refs).
 */
export interface SessionSSECompleteContext {
  sessionRef: MutableRefObject<SessionData | null>;
  setSession: Dispatch<SetStateAction<SessionData | null>>;
  storeSessionData: (sessionId: string, data: SessionData) => void;
  setActiveStreams: Dispatch<SetStateAction<number>>;
  setIsUploadStreaming: Dispatch<SetStateAction<boolean>>;
  streamingMessageIdRef: MutableRefObject<string | null>;
  streamingBufferRef: MutableRefObject<string>;
  streamingContentRef: MutableRefObject<string>;
  streamingPartsRef: MutableRefObject<MessagePart[]>;
  metadataDetectorRef: MutableRefObject<MetadataDetectionState | null>;
  isInsideJsonBlockRef: MutableRefObject<boolean>;
  streamCompletionInProgressRef: MutableRefObject<boolean>;
  streamEndedRef: MutableRefObject<boolean>;
  isFirstStreamRef: MutableRefObject<boolean>;
  firstStreamChunksRef: MutableRefObject<string[]>;
  typingQueueRef: MutableRefObject<string[]>;
  isTypingRef: MutableRefObject<boolean>;
  shouldDispatchInitialStreamCompleteRef: MutableRefObject<boolean>;
  pendingTextStreamCompleteCallbackRef: MutableRefObject<(() => void) | null>;
}

export type HandleSSECompleteFn = () => void;

/**
 * Creates the SSE completion handler: processes first-stream chunks, finalizes
 * message (content/parts/structuredData), clears refs, dispatches events.
 */
export function createHandleSSEComplete(
  ctx: SessionSSECompleteContext,
): HandleSSECompleteFn {
  const {
    sessionRef,
    setSession,
    storeSessionData: storeData,
    setActiveStreams,
    setIsUploadStreaming,
    streamingMessageIdRef,
    streamingBufferRef,
    streamingContentRef,
    streamingPartsRef,
    metadataDetectorRef,
    isInsideJsonBlockRef,
    streamCompletionInProgressRef,
    streamEndedRef,
    isFirstStreamRef,
    firstStreamChunksRef,
    typingQueueRef,
    isTypingRef,
    shouldDispatchInitialStreamCompleteRef,
    pendingTextStreamCompleteCallbackRef,
  } = ctx;

  return function handleSSEComplete() {
    if (streamCompletionInProgressRef.current) return;

    const messageId = streamingMessageIdRef.current;
    const session = sessionRef.current;
    if (!session || !messageId) return;

    if (isFirstStreamRef.current && firstStreamChunksRef.current.length > 0) {
      const chunks = [...firstStreamChunksRef.current];
      firstStreamChunksRef.current = [];
      isFirstStreamRef.current = false;

      chunks.forEach((chunkContent) => {
        const rawChunk = chunkContent;
        const detectedTitles = extractConversationTitleValues(rawChunk);
        if (detectedTitles.length > 0) {
          const title = detectedTitles[detectedTitles.length - 1];
          window.dispatchEvent(
            new CustomEvent("conversation-title-detected", {
              detail: { title },
            }),
          );
        }

        const chunk = stripConversationTitleFields(rawChunk);
        const trimmed = chunk.trim();

        if (chunk.includes("```json")) {
          isInsideJsonBlockRef.current = true;
          return;
        }
        if (isInsideJsonBlockRef.current && trimmed.startsWith("```")) {
          isInsideJsonBlockRef.current = false;
          return;
        }
        if (isInsideJsonBlockRef.current) return;

        if (!metadataDetectorRef.current) {
          metadataDetectorRef.current = createMetadataDetector();
        }
        const detectorResult = processStreamChunk(
          chunk,
          metadataDetectorRef.current,
        );

        if (
          detectorResult.hasNewMetadata &&
          detectorResult.detectedMetadata.length > 0 &&
          streamingMessageIdRef.current
        ) {
          if (typingQueueRef.current.length > 0) {
            const remainingText = typingQueueRef.current.join("");
            typingQueueRef.current = [];
            const lastPart =
              streamingPartsRef.current[streamingPartsRef.current.length - 1];
            if (lastPart && lastPart.type === "text") {
              lastPart.value += remainingText;
            } else {
              streamingPartsRef.current.push({
                type: "text",
                value: remainingText,
              });
            }
          }
          const metaIdx = chunk.toLowerCase().indexOf("<metadata>");
          if (metaIdx > 0) {
            const beforeMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(0, metaIdx),
              streamingBufferRef.current,
            );
            if (beforeMeta.trim().length > 0) {
              const lastPart =
                streamingPartsRef.current[streamingPartsRef.current.length - 1];
              if (lastPart && lastPart.type === "text") {
                lastPart.value += beforeMeta;
              } else {
                streamingPartsRef.current.push({
                  type: "text",
                  value: beforeMeta,
                });
              }
              streamingBufferRef.current += beforeMeta;
            }
          }
          detectorResult.detectedMetadata.forEach((meta) => {
            streamingPartsRef.current.push({ type: "metadata", value: meta });
            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: {
                  messageId: streamingMessageIdRef.current,
                  metadata: [meta],
                },
              }),
            );
          });
          const metaEndIdx = chunk.toLowerCase().indexOf("</metadata>");
          if (metaEndIdx >= 0) {
            const afterMeta = ensureChunkFormattingForMarkdown(
              chunk.slice(metaEndIdx + "</metadata>".length),
              streamingBufferRef.current,
            );
            const afterTrimmed = afterMeta.trim();
            if (afterTrimmed.length > 0 && !/^\s*```\s*$/.test(afterTrimmed)) {
              typingQueueRef.current.push(afterMeta);
              streamingBufferRef.current += afterMeta;
            }
          }
        } else {
          const capturing =
            metadataDetectorRef.current?.capturing ||
            !!metadataDetectorRef.current?.buffer?.includes("<metadata>");
          if (capturing) return;
          const cleanChunk = ensureChunkFormattingForMarkdown(
            chunk.replace(/<metadata>/gi, "").replace(/<\/metadata>/gi, ""),
            streamingBufferRef.current,
          );
          if (
            cleanChunk &&
            cleanChunk.trim().length > 0 &&
            !/^\s*```\s*$/.test(cleanChunk.trim())
          ) {
            typingQueueRef.current.push(cleanChunk);
            streamingBufferRef.current += cleanChunk;
          }
        }
      });

      if (typingQueueRef.current.length > 0) {
        const allQueuedText = typingQueueRef.current.join("");
        typingQueueRef.current = [];
        const lastPart =
          streamingPartsRef.current[streamingPartsRef.current.length - 1];
        if (lastPart && lastPart.type === "text") {
          lastPart.value += allQueuedText;
        } else {
          streamingPartsRef.current.push({
            type: "text",
            value: allQueuedText,
          });
        }
        setSession((prev) => {
          if (!prev) return prev;
          const idx = prev.messages.findIndex((m) => m.id === messageId);
          if (idx === -1) return prev;
          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...updatedMessages[idx],
            content: streamingBufferRef.current,
            parts: [...streamingPartsRef.current],
            hasMetadata:
              (metadataDetectorRef.current?.detectedBlocks.length ?? 0) > 0,
          };
          return { ...prev, messages: updatedMessages };
        });
      }
    }

    streamCompletionInProgressRef.current = true;
    streamEndedRef.current = true;
    setIsUploadStreaming(false);
    setActiveStreams((prev) => Math.max(0, prev - 1));

    if (shouldDispatchInitialStreamCompleteRef.current) {
      shouldDispatchInitialStreamCompleteRef.current = false;
      window.dispatchEvent(new Event("initial-stream-complete"));
    }
    const textStreamCb = pendingTextStreamCompleteCallbackRef.current;
    if (textStreamCb) {
      pendingTextStreamCompleteCallbackRef.current = null;
      textStreamCb();
    }

    setSession((prev) => {
      if (!prev) return prev;
      const idx = prev.messages.findIndex((msg) => msg.id === messageId);
      if (idx === -1) return prev;
      const updated = [...prev.messages];
      updated[idx] = { ...updated[idx], isStreaming: false };
      return { ...prev, messages: updated };
    });

    const finalizeStream = () => {
      if (metadataDetectorRef.current && messageId) {
        const detector = metadataDetectorRef.current;
        if (detector.buffer) {
          const result = processStreamChunk("", detector);
          if (result.hasNewMetadata && result.detectedMetadata.length > 0) {
            window.dispatchEvent(
              new CustomEvent("metadata-detected", {
                detail: { messageId, metadata: result.detectedMetadata },
              }),
            );
          }
        }
      }

      setSession((prev) => {
        if (!prev) return prev;
        const messageIndex = prev.messages.findIndex(
          (msg) => msg.id === messageId,
        );
        if (messageIndex === -1) {
          return prev;
        }
        const currentMessage = prev.messages[messageIndex];
        const updatedMessages = [...prev.messages];
        const rawBuffer =
          metadataDetectorRef.current?.buffer ?? streamingBufferRef.current;
        const strippedText = rawBuffer.replace(
          /<metadata>[\s\S]*?<\/metadata>/gi,
          "",
        );
        const trimmedForJson = strippedText.trim();

        // If the message never received any content (e.g. context-switch warning
        // stream), remove the empty placeholder instead of leaving a blank bubble.
        // IMPORTANT: use session message state for this check, NOT the shared refs
        // (streamingPartsRef / streamingBufferRef) which may already have been
        // reset/overwritten by a subsequent stream started via startTextStreamOnly.
        const sessionContent = (currentMessage.content || "").trim();
        const sessionHasTextParts = (currentMessage.parts ?? []).some(
          (p) => p.type === "text" && (p.value || "").trim().length > 0,
        );
        if (!sessionContent && !sessionHasTextParts && !currentMessage.canvasData) {
          const filtered = prev.messages.filter((m) => m.id !== messageId);
          const updated = { ...prev, messages: filtered };
          storeData(updated.sessionId, updated);
          return updated;
        }
        const hasMetadata =
          (metadataDetectorRef.current?.detectedBlocks.length ?? 0) > 0;
        const finalParts = [...streamingPartsRef.current];
        const looksLikeJSON =
          trimmedForJson.startsWith("[") || trimmedForJson.startsWith("{");

        if (trimmedForJson.length > 0 && looksLikeJSON) {
          const parseResult = processStreamedJSON(trimmedForJson);
          if (parseResult.success && parseResult.data) {
            const data = parseResult.data;
            if (
              Array.isArray(data) &&
              data.length > 0 &&
              typeof data[0] === "object" &&
              data[0] != null &&
              "Step No." in data[0]
            ) {
              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: "",
                parts: finalParts,
                isStreaming: false,
                isFinal: true,
                hasMetadata,
                structuredData: { steps: data as StepItem[] },
                metadataSubmitted: false,
              };
            } else {
              const existingContent = currentMessage.content || "";
              const finalContent =
                existingContent.trim().length > 0
                  ? existingContent
                  : strippedText;
              updatedMessages[messageIndex] = {
                ...currentMessage,
                content: finalContent,
                parts: finalParts,
                isStreaming: false,
                isFinal: true,
                hasMetadata,
                metadataSubmitted: hasMetadata ? false : undefined,
              };
            }
          } else {
            const existingContent = currentMessage.content || "";
            const finalContent =
              existingContent.trim().length > 0
                ? existingContent
                : strippedText;
            updatedMessages[messageIndex] = {
              ...currentMessage,
              content: finalContent,
              parts: finalParts,
              isStreaming: false,
              isFinal: true,
              hasMetadata,
              metadataSubmitted: hasMetadata ? false : undefined,
            };
          }
        } else {
          const existingContent = currentMessage.content || "";
          const finalContent =
            existingContent.trim().length > 0 ? existingContent : strippedText;
          updatedMessages[messageIndex] = {
            ...currentMessage,
            content: finalContent,
            parts: finalParts,
            isStreaming: false,
            isFinal: true,
            hasMetadata,
          };
        }
        const updated = { ...prev, messages: updatedMessages };
        storeData(updated.sessionId, updated);
        return updated;
      });

      streamingMessageIdRef.current = null;
      streamCompletionInProgressRef.current = false;
      streamingBufferRef.current = "";
      streamingContentRef.current = "";
      isInsideJsonBlockRef.current = false;
      if (metadataDetectorRef.current) {
        resetMetadataDetector(metadataDetectorRef.current);
        metadataDetectorRef.current = null;
      }
    };

    const waitForTyping = () => {
      if (typingQueueRef.current.length === 0 && !isTypingRef.current) {
        finalizeStream();
      } else {
        setTimeout(waitForTyping, 40);
      }
    };
    waitForTyping();
  };
}

/**
 * Context passed to createHandleSSEMessage. Contains refs and callbacks
 * needed for SSE content streaming, metadata detection, and typing queue.
 */
export interface SessionStreamingContext {
  sessionRef: MutableRefObject<SessionData | null>;
  setSession: Dispatch<SetStateAction<SessionData | null>>;
  storeSessionData: (sessionId: string, data: SessionData) => void;
  updateLastUploadingFileMessage: (
    payload: UpdateLastUploadingFileMessagePayload,
  ) => void;
  handleSSEComplete: () => void;
  processTypingQueue: () => void;
  streamingMessageIdRef: MutableRefObject<string | null>;
  streamingBufferRef: MutableRefObject<string>;
  streamingPartsRef: MutableRefObject<MessagePart[]>;
  metadataDetectorRef: MutableRefObject<MetadataDetectionState | null>;
  isInsideJsonBlockRef: MutableRefObject<boolean>;
  typingQueueRef: MutableRefObject<string[]>;
  isTypingRef: MutableRefObject<boolean>;
  isFirstStreamRef: MutableRefObject<boolean>;
  firstStreamChunksRef: MutableRefObject<string[]>;
}

export type HandleSSEMessageFn = (sseMessage: SSEMessage) => void;

/**
 * Creates the SSE message handler for content streaming, metadata detection,
 * and upload_complete/stream_start/system_generated/stream_end/error.
 */
export function createHandleSSEMessage(
  ctx: SessionStreamingContext,
): HandleSSEMessageFn {
  const {
    sessionRef,
    setSession,
    storeSessionData: storeData,
    updateLastUploadingFileMessage,
    handleSSEComplete,
    processTypingQueue,
    streamingMessageIdRef,
    streamingBufferRef,
    streamingPartsRef,
    metadataDetectorRef,
    isInsideJsonBlockRef,
    typingQueueRef,
    isTypingRef,
    isFirstStreamRef,
    firstStreamChunksRef,
  } = ctx;

  return function handleSSEMessage(sseMessage: SSEMessage) {
    const session = sessionRef.current;
    if (!session) return;

    if (sseMessage.type === "upload_complete" && sseMessage.file_name != null) {
      updateLastUploadingFileMessage({
        uploading: false,
        objectPath: sseMessage.object_path,
        minioBucketName: sseMessage.bucket,
        documentPath: sseMessage.object_path,
        fileName: sseMessage.file_name,
      });
    }

    if (
      sseMessage.type === "stream_start" &&
      !streamingMessageIdRef.current &&
      session
    ) {
      const assistantMessageId = `assistant-${Date.now()}`;
      const assistantMessage: ChatMessage = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
        parts: [],
        timestamp: new Date(),
        isStreaming: true,
      };
      streamingMessageIdRef.current = assistantMessageId;
      streamingBufferRef.current = "";
      streamingPartsRef.current = [];
      typingQueueRef.current = [];
      isTypingRef.current = false;
      firstStreamChunksRef.current = [];
      setSession((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          messages: [...prev.messages, assistantMessage],
        };
        storeData(updated.sessionId, updated);
        return updated;
      });
      return;
    }

    if (sseMessage.type === "system_generated" && sseMessage.metadata) {
      window.dispatchEvent(
        new CustomEvent("llm-system-event", {
          detail: { ...sseMessage.metadata, chatSessionId: session.sessionId },
        }),
      );
      // When a journey is created, attach canvasData to the current (or last) assistant message
      const meta = sseMessage.metadata as Record<string, unknown>;

      const metaEventName =
        (typeof meta["eventName"] === "string" ? (meta["eventName"] as string) : "") ||
        (typeof meta["event"] === "string" ? (meta["event"] as string) : "");
      if (metaEventName === "journey_source") {
        const details =
          meta["details"] && typeof meta["details"] === "object"
            ? (meta["details"] as Record<string, unknown>)
            : null;
        const flowName =
          (typeof meta["flow_name"] === "string" ? (meta["flow_name"] as string) : null) ||
          (details && typeof details["flow_name"] === "string"
            ? (details["flow_name"] as string)
            : null);
        if (flowName) {
          useFlowKindStore.getState().setFlowName(flowName);
        }
      }

      if (meta["event"] === "journey_created") {
        const journeyId = meta["journey_id"] as string | undefined;
        if (journeyId) {
          const targetId = streamingMessageIdRef.current;
          setSession((prev) => {
            if (!prev) return prev;
            const idx = targetId
              ? prev.messages.findIndex((m) => m.id === targetId)
              : [...prev.messages].reverse().findIndex((m) => m.role === "assistant");
            const resolvedIdx =
              targetId
                ? idx
                : idx !== -1
                  ? prev.messages.length - 1 - idx
                  : -1;
            if (resolvedIdx === -1) return prev;
            const updatedMessages = [...prev.messages];
            updatedMessages[resolvedIdx] = {
              ...updatedMessages[resolvedIdx],
              canvasData: { kind: "journey", title: "Journey", journeyId },
            };
            const updated = { ...prev, messages: updatedMessages };
            storeData(updated.sessionId, updated);
            return updated;
          });
        }
      }
      return;
    }

    if (sseMessage.type === "stream_end") {
      isInsideJsonBlockRef.current = false;
      handleSSEComplete();
      return;
    }

    if (sseMessage.type === "error") {
      handleSSEComplete();
      return;
    }

    if (sseMessage.type === "link" && sseMessage.content && streamingMessageIdRef.current) {
      const links = parseLinkContent(sseMessage.content);
      if (links.length > 0) {
        streamingPartsRef.current.push({ type: "link", value: links });
        const messageId = streamingMessageIdRef.current;
        setSession((prev) => {
          if (!prev) return prev;
          const idx = prev.messages.findIndex((m) => m.id === messageId);
          if (idx === -1) return prev;
          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...updatedMessages[idx],
            parts: [...streamingPartsRef.current],
          };
          return { ...prev, messages: updatedMessages };
        });
      }
      return;
    }

    if (sseMessage.type === "mcp-ui") {
      const fields = sseMessage as unknown as Record<string, unknown>;
      const mcpContent =
        typeof fields.content === "string" ? (fields.content as string) : "";
      if (!mcpContent || mcpContent.trim() === "") {
        return;
      }

      let parsedContent: Record<string, unknown> | null = null;
      try {
        parsedContent = JSON.parse(mcpContent) as Record<string, unknown>;
      } catch {
        parsedContent = null;
      }
      const hasHitl =
        parsedContent != null &&
        typeof parsedContent === "object" &&
        "_hitl" in parsedContent;

      if (hasHitl || fields.hitl === true) {
        void import("../stores/useHitlStore").then(({ useHitlStore }) => {
          useHitlStore.getState().setPending({
            request_id:
              typeof fields.request_id === "string"
                ? (fields.request_id as string)
                : "",
            message:
              typeof fields.message === "string" ? (fields.message as string) : "",
            options: Array.isArray(fields.options) ? (fields.options as string[]) : [],
            input_type:
              typeof fields.input_type === "string"
                ? (fields.input_type as string)
                : "",
            scenario:
              typeof fields.scenario === "string" ? (fields.scenario as string) : "",
            step_id:
              typeof fields.step_id === "string" ? (fields.step_id as string) : null,
            step_name:
              typeof fields.step_name === "string" ? (fields.step_name as string) : null,
            tool_name:
              typeof fields.tool_name === "string" ? (fields.tool_name as string) : null,
            workflow_id:
              typeof fields.workflow_id === "string" ? (fields.workflow_id as string) : null,
            mcpContent,
          });
        });
        window.dispatchEvent(
          new CustomEvent("hitl-mcp-message", { detail: { content: mcpContent } }),
        );
        return;
      }

      if (fields.placement === "canvas") {
        void import("../stores/useCanvasStore").then(({ useCanvasStore }) => {
          useCanvasStore.getState().push({
            id: `canvas-${Date.now()}`,
            content: mcpContent,
            meta: {
              step_id: typeof fields.step_id === "string" ? (fields.step_id as string) : null,
              step_name:
                typeof fields.step_name === "string" ? (fields.step_name as string) : null,
              workflow_id:
                typeof fields.workflow_id === "string"
                  ? (fields.workflow_id as string)
                  : null,
              kind: typeof fields.kind === "string" ? (fields.kind as string) : null,
            },
          });
        });
        return;
      }

      window.dispatchEvent(
        new CustomEvent("hitl-mcp-message", { detail: { content: mcpContent } }),
      );
      return;
    }

    if (sseMessage.type === "content" && sseMessage.content) {
      if (isFirstStreamRef.current) {
        firstStreamChunksRef.current.push(sseMessage.content);
        return;
      }

      const rawChunk = sseMessage.content;
      const detectedTitles = extractConversationTitleValues(rawChunk);
      if (detectedTitles.length > 0) {
        const title = detectedTitles[detectedTitles.length - 1];
        window.dispatchEvent(
          new CustomEvent("conversation-title-detected", {
            detail: { title },
          }),
        );
      }

      const chunk = stripConversationTitleFields(rawChunk);
      const trimmed = chunk.trim();

      if (chunk.includes("```json")) {
        isInsideJsonBlockRef.current = true;
        return;
      }

      if (isInsideJsonBlockRef.current && trimmed.startsWith("```")) {
        isInsideJsonBlockRef.current = false;
        return;
      }

      if (isInsideJsonBlockRef.current) return;

      if (!metadataDetectorRef.current) {
        metadataDetectorRef.current = createMetadataDetector();
      }

      const detectorResult = processStreamChunk(
        chunk,
        metadataDetectorRef.current,
      );

      if (
        detectorResult.hasNewMetadata &&
        detectorResult.detectedMetadata.length > 0 &&
        streamingMessageIdRef.current
      ) {
        if (typingQueueRef.current.length > 0) {
          const remainingText = typingQueueRef.current.join("");
          typingQueueRef.current = [];

          const lastPart =
            streamingPartsRef.current[streamingPartsRef.current.length - 1];

          if (lastPart && lastPart.type === "text") {
            lastPart.value += remainingText;
          } else {
            streamingPartsRef.current.push({
              type: "text",
              value: remainingText,
            });
          }
        }

        const metaIdx = chunk.toLowerCase().indexOf("<metadata>");
        if (metaIdx > 0) {
          const beforeMeta = ensureChunkFormattingForMarkdown(
            chunk.slice(0, metaIdx),
            streamingBufferRef.current,
          );
          if (beforeMeta.trim().length > 0) {
            const lastPart =
              streamingPartsRef.current[streamingPartsRef.current.length - 1];
            if (lastPart && lastPart.type === "text") {
              lastPart.value += beforeMeta;
            } else {
              streamingPartsRef.current.push({
                type: "text",
                value: beforeMeta,
              });
            }
            streamingBufferRef.current += beforeMeta;
          }
        }

        detectorResult.detectedMetadata.forEach((meta) => {
          streamingPartsRef.current.push({
            type: "metadata",
            value: meta,
          });

          window.dispatchEvent(
            new CustomEvent("metadata-detected", {
              detail: {
                messageId: streamingMessageIdRef.current,
                metadata: [meta],
              },
            }),
          );

          // Trigger session list refresh when execution completes
          try {
            if (
              meta &&
              typeof meta === "object" &&
              ("event" in meta || "eventStatus" in meta)
            ) {
              const metaFields = meta as {
                event?: unknown;
                eventStatus?: unknown;
              };
              const event = metaFields.event;
              const eventStatus = metaFields.eventStatus;
              if (
                event === "journey_run_completed" ||
                eventStatus === "journey_run_completed"
              ) {
                useTabContentStore.getState().triggerSessionListRefresh();
              }
            }
          } catch (error) {
            console.error("Failed to trigger session list refresh:", error);
          }
        });

        const metaEndIdx = chunk.toLowerCase().indexOf("</metadata>");
        if (metaEndIdx >= 0) {
          const afterMeta = ensureChunkFormattingForMarkdown(
            chunk.slice(metaEndIdx + "</metadata>".length),
            streamingBufferRef.current,
          );
          const afterTrimmed = afterMeta.trim();
          if (afterTrimmed.length > 0 && !/^\s*```\s*$/.test(afterTrimmed)) {
            typingQueueRef.current.push(afterMeta);
            streamingBufferRef.current += afterMeta;
            processTypingQueue();
          }
        }

        setSession((prev) => {
          if (!prev) return prev;

          const idx = prev.messages.findIndex(
            (m) => m.id === streamingMessageIdRef.current,
          );
          if (idx === -1) return prev;

          const updatedMessages = [...prev.messages];
          updatedMessages[idx] = {
            ...updatedMessages[idx],
            parts: [...streamingPartsRef.current],
            hasMetadata: true,
          };

          return { ...prev, messages: updatedMessages };
        });
      } else {
        const capturing =
          metadataDetectorRef.current?.capturing ||
          !!metadataDetectorRef.current?.buffer?.includes("<metadata>");
        if (
          capturing ||
          (detectorResult.hasNewMetadata &&
            detectorResult.detectedMetadata.length > 0)
        ) {
          return;
        }

        const cleanChunk = ensureChunkFormattingForMarkdown(
          chunk.replace(/<metadata>/gi, "").replace(/<\/metadata>/gi, ""),
          streamingBufferRef.current,
        );

        if (!cleanChunk || cleanChunk.trim().length === 0) return;
        if (/^\s*```\s*$/.test(cleanChunk.trim())) return;

        typingQueueRef.current.push(cleanChunk);
        streamingBufferRef.current += cleanChunk;

        processTypingQueue();
      }
    }
  };
}
