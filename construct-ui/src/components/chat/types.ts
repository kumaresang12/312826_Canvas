import type { ReactNode } from 'react';

import type { ChatMessage, FileUploadItem } from './chatTypes';
import type { SSEMessage } from './useSSE';

export type { ChatMessage, FileUploadItem };
export type { SSEMessage };

// ---------------------------------------------------------------------------
// Send / stream options
// ---------------------------------------------------------------------------

export interface SendOptions {
  askMode?: boolean | null;
  shareProjectContext?: boolean;
  versionId?: string | null;
}

// ---------------------------------------------------------------------------
// Render slot props — injected by the consumer for complex sub-renderers
// ---------------------------------------------------------------------------

/** Props passed to the renderForm slot. */
export interface FormRenderSlotProps {
  formId: string;
  messageId?: string;
  onFormSubmit?: (responseText: string) => void;
  onAddUserMessageOnly?: (text: string) => void;
  isSubmitted?: boolean;
  chatSessionId?: string;
  projectId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  onActivateGeneratePPTLock?: (messageId: string) => void;
  onReleaseToolLock?: () => void;
}

/** Props passed to the renderMcp slot. */
export interface McpRenderSlotProps {
  chatSessionId?: string;
  projectId?: string;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onGeneratePPTFailed?: () => void;
  onAddUserMessageOnly?: (content: string) => void;
  onAddAssistantMessageOnly?: (content: string) => void;
  onConfirmSubmit?: (responseText: string) => void;
}

// ---------------------------------------------------------------------------
// Tool-lock state (generate_ppt, word export, etc.)
// ---------------------------------------------------------------------------

export interface ToolLock {
  messageId: string;
  toolName: string;
}

// ---------------------------------------------------------------------------
// ChatPanel props
// ---------------------------------------------------------------------------

export interface ChatPanelProps {
  // ── Data ──────────────────────────────────────────────────────────────────
  messages: ChatMessage[];
  chatSessionId?: string;
  projectId?: string;
  isLoading?: boolean;
  isStreaming?: boolean;
  activeStreams?: number;

  // ── Initial seeds ─────────────────────────────────────────────────────────
  initialAgent?: string;
  initialModel?: string;
  initialBoundaryMessageId?: string | null;
  journeyActiveVersionId?: string | null;
  journeyActiveVersionLabel?: string | null;

  // ── Flags ─────────────────────────────────────────────────────────────────
  isReadOnly?: boolean;
  isTemplateNoEdit: boolean;
  isTemplateReadOnly: boolean;
  isAgentCreationTab?: boolean;

  // ── Send / stream callbacks ───────────────────────────────────────────────
  onSendMessage?: (
    content: string,
    model?: string,
    options?: SendOptions,
  ) => Promise<void>;
  startTextStreamOnly?: (
    content: string,
    onStreamComplete?: () => void,
    options?: SendOptions,
  ) => void;
  onStartUploadStream?: () => void;
  clearUploadStreaming?: () => void;
  onFailUploadStream?: () => void;
  processSSEMessage?: (event: SSEMessage) => void;

  // ── Message injection callbacks ───────────────────────────────────────────
  onAddFileUploadMessages?: (
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ) => void;
  onAddUserMessageOnly?: (content: string) => void;
  onAddAssistantMessageOnly?: (content: string) => void;
  onMetadataSubmit?: (messageId: string) => void;

  // ── Artifact callbacks ────────────────────────────────────────────────────
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;

  // ── UI callbacks ──────────────────────────────────────────────────────────
  onCloseChat?: () => void;

  // ── Slots / render props ──────────────────────────────────────────────────
  /** Render a metadata form for the given formId. Injected by the consumer. */
  renderForm?: (props: FormRenderSlotProps) => ReactNode;
  /** Render an MCP_UI message. Injected by the consumer. */
  renderMcp?: (message: ChatMessage, props: McpRenderSlotProps) => ReactNode;
  /** Custom empty state for the message area (e.g. agent preview). */
  previewEmptyState?: ReactNode;
}

// ---------------------------------------------------------------------------
// ChatHeader props
// ---------------------------------------------------------------------------

export interface ChatHeaderProps {
  title?: string;
  showVersionHistory: boolean;
  onToggleVersionHistory: () => void;
  onClose?: () => void;
  isVersionView?: boolean;
}

// ---------------------------------------------------------------------------
// ChatInput props
// ---------------------------------------------------------------------------

export interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onFileSelect: (files: File[]) => void;
  selectedFiles: File[];
  onRemoveFile: (index: number) => void;
  isDisabled?: boolean;
  isLocked?: boolean;
  lockReason?: string;
  placeholder?: string;
  selectedAgent: string;
  onAgentChange: (agent: string) => void;
  selectedModel: string;
  onModelChange: (model: string) => void;
  isStreaming?: boolean;
  secretEvent?: SecretDetectedEvent | null;
  onDismissSecret?: () => void;
}

/** Minimal secret detection event for the notification banner. */
export interface SecretDetectedEvent {
  id: string;
  label: string;
}
