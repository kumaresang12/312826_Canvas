import type { FormMetadata } from '../llm-form-engine/types';

import type { SSEMessage } from './useSSE';

/**
 * Session state types (used by useSession and consumers).
 */

export interface SessionData {
  sessionId: string;
  journeyId?: string;
  projectId?: string;
  /** Journey/conversation title (e.g. from GET chat-session or draft); used for app-canvas__doc-tab-title. */
  title?: string | null;
  /** Journey status: journey_started, journey_completed, etc. */
  journeyStatus?: string;
  messages: ChatMessage[];
  canvasState?: unknown;
  metadata?: Record<string, unknown>;
}

export interface StepItem {
  'Step No.': string;
  'Step Name': string;
  Description: string;
  'Pre-Requisite': string | null;
}

export type MessagePart =
  | { type: 'text'; value: string }
  | { type: 'metadata'; value: FormMetadata };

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
  role: 'user' | 'assistant' | 'system';
  content: string; // Kept for backward compatibility, but parts is the source of truth
  parts?: MessagePart[]; // Sequential parts preserving stream order (text + metadata)
  fileUploads?: FileUploadItem[]; // File upload bubbles (file-only flow)
  /** Artifact or MCP UI message */
  type?: 'artifact' | 'MCP_UI' | 'file';
  artifactType?: 'ppt';
  url?: string;
  fileName?: string;
  /** For type='file': base64-encoded file content to download directly in the browser */
  base64Data?: string;
  /** For type='file': MIME type used when creating the download Blob */
  mimeType?: string;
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
  /** True when user message created from Home initial flow (text+files); skip duplicate add in ChatPanel */
  isInitialCombined?: boolean;
  /** Accumulated reasoning/thinking thread from system_generated events during streaming */
  reasoningThread?: Array<{ subject: string; content: string; kind?: 'journey_source' }>;
  /**
   * Routing target for MCP_UI messages:
   * - 'chat'   → small component (button, inputForm, multiselect…) rendered inside chat panel
   * - 'canvas' → large component (table, dashboard, graph…) rendered in the canvas area
   * Defaults to 'chat' when absent for backward compatibility.
   */
  mcpRenderTarget?: 'chat' | 'canvas';
}

export interface SendMessageOptions {
  shareProjectContext?: boolean;
  askMode?: boolean | null;
}

export type SessionStatus = 'idle' | 'loading' | 'ready' | 'error';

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
  addFileUploadMessages: (files: File[], content?: string, isInitialCombined?: boolean) => void;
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
  /** Add a file-download message to chat (e.g. injected via mcp-file-download event) */
  addFileMessage: (payload: { fileName?: string; mimeType?: string; base64Data: string }) => void;
}
