import type { FormMetadata } from "../llm-form-engine/types";
import type { CollabStepAccessFromApi } from "../api/session-api";

import type { SSEMessage } from "./useSSE";

/**
 * Session state types (used by useSession and consumers).
 */

export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  /** Chat session type (e.g. collab-chat) from chat session APIs. */
  chatType?: string | null;
  /** Per-step collaboration access for collab chats. */
  collab?: CollabStepAccessFromApi[] | null;
  /** Journey/conversation title (e.g. from GET chat-session or draft); used for app-canvas__doc-tab-title. */
  title?: string | null;
  /** Journey status: journey_started, journey_completed, etc. */
  journeyStatus?: string;
  messages: ChatMessage[];
  canvasState?: unknown;
  metadata?: Record<string, unknown>;
  /** Server-side active_version_id from the Journey entity, set during session resume (Phase 11). */
  journeyActiveVersionId?: string | null;
  /** Cached label for the active journey version (from Journey.active_version_label). */
  journeyActiveVersionLabel?: string | null;
}

export interface StepItem {
  "Step No.": string;
  "Step Name": string;
  Description: string;
  "Pre-Requisite": string | null;
}

export interface LinkItem {
  label: string;
  url: string;
  badge?: string;
  description?: string;
}

export type MessagePart =
  | { type: "text"; value: string }
  | { type: "metadata"; value: FormMetadata }
  | { type: "link"; value: LinkItem[] };

/** File upload item for user messages (file-only flow) */
export interface FileUploadItem {
  fileName: string;
  uploading: boolean;
  objectPath?: string;
  /** When set (e.g. from history type=document), show download button using this URL */
  downloadUrl?: string;
  /** History document from MinIO: bucket name for presigned-url API */
  minioBucketName?: string;
  /** History document from MinIO: document path for presigned-url API; used with minioBucketName for on-demand download */
  documentPath?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string; // Kept for backward compatibility, but parts is the source of truth
  parts?: MessagePart[]; // Sequential parts preserving stream order (text + metadata)
  fileUploads?: FileUploadItem[]; // File upload bubbles (file-only flow)
  /** Artifact or MCP UI message */
  type?: "artifact" | "MCP_UI";
  artifactType?: string;
  url?: string;
  fileName?: string;
  /** For PPT artifact messages from history: MinIO bucket name for on-demand presigned URL */
  minioBucketName?: string;
  /** For PPT artifact messages from history: document path in bucket for on-demand presigned URL */
  documentPath?: string;
  timestamp: Date;
  timeTakenSeconds?: number;
  isStreaming?: boolean; // Indicates if message is currently being streamed
  preMetadataText?: string; // DEPRECATED: Use parts instead
  postMetadataText?: string; // DEPRECATED: Use parts instead
  structuredData?: {
    steps?: StepItem[];
    strategyFlow?: unknown;
    journeyEvent?: unknown;
  }; // Parsed JSON structure (e.g., steps array)
  isFinal?: boolean; // Indicates if message is complete (streaming finished, no pending metadata)
  metadataSubmitted?: boolean; // Indicates if metadata form has been submitted
  hasMetadata?: boolean; // Indicates if message contains metadata forms
  submittedInputs?: Record<string, unknown>;
  /** True when user message created from Home initial flow (text+files); skip duplicate add in ChatPanel */
  isInitialCombined?: boolean;
  /** Accumulated reasoning/thinking thread from system_generated events during streaming */
  reasoningThread?: Array<{
    subject: string;
    content: string;
    kind?: "journey_source";
    /** For journey_source entries: mode from flow_name */
    mode?: string;
    /** For journey_source entries: model name */
    model?: string;
    /** For journey_source entries: links to show in expanded state */
    links?: LinkItem[];
  }>;
  /** Canvas data attached to this message — present when message triggered a canvas update */
  canvasData?: {
    /** 'ask' for mdRenderer markdown canvas, 'journey' for agent journey canvas */
    kind: "ask" | "journey";
    /** Display title (cropped in UI) */
    title: string;
    /** For ask mode: the raw markdown content to download */
    markdown?: string;
    /** For journey mode: the journey id to navigate to */
    journeyId?: string;
  };
}

export interface SendMessageOptions {
  shareProjectContext?: boolean;
  askMode?: boolean | null;
}

export type SessionStatus = "idle" | "loading" | "ready" | "error";

/** Return type of the useSession hook. */
export interface UseSessionReturn {
  session: SessionData | null;
  status: SessionStatus;
  error: Error | null;
  isLoading: boolean;
  initializeSession: (journeyId?: string, projectId?: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  retry: () => Promise<void>;
  sendMessage: (content: string, options?: SendMessageOptions) => Promise<void>;
  isStreaming: boolean;
  activeStreams: number;
  handleMetadataSubmit: (messageId: string) => void;
  addFileUploadMessages: (
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ) => void;
  startTextStreamOnly: (content: string, onStreamComplete?: () => void) => void;
  startUploadStream: () => void;
  processSSEMessage: (event: SSEMessage) => void;
  clearUploadStreaming: () => void;
  failUploadStream: () => void;
  appendPPTArtifactMessage: (presignedUrl: string, key?: string) => void;
  /** Add a user message to chat without calling stream (e.g. for Generate PPT Yes flow) */
  addUserMessageOnly: (content: string) => void;
  /** Add an assistant message to chat without calling stream (e.g. system/agent notifications) */
  addAssistantMessageOnly: (content: string) => void;
}
