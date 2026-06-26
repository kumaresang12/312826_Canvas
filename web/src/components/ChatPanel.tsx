import {
  Dropdown,
  EllipseLoader,
  Toast,
  type DropdownOption,
} from "@reinvention-ai/canvas-core";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BsCheck } from "react-icons/bs";
import { LuChevronRight } from "react-icons/lu";
import { useNavigate } from "react-router-dom";

import {
  API_BASE_URL,
  useAddChatHistoryProjectContext,
  useCreateChatSession,
  useCreateProject,
  useGetChatSessionHistory,
  useGetJourneyVersion,
  useGetJourneyVersions,
  useGetPresignedArtifactUrl,
  useRemoveChatHistoryProjectContext,
  useRenameChatSession,
  postHitlResponse,
  type JourneyVersionItem,
} from "../api/session-api";
import { authFetch } from "../api/auth-fetch";
import { ROUTE_PATHS } from "../router/paths";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import { useHitlStore } from "../stores/useHitlStore";
import {
  emitAssistantThinkingStart,
  emitAssistantThinkingStop,
  isEventForActiveChat,
  type ChatScopedEventDetail,
} from "../events/chatEvents";
import type { ChatMessage, FileUploadItem } from "../hooks/useSession";
import {
  GUARDRAILS_UPLOAD_CONFIRMATION_EVENT,
  type GuardrailsUploadConfirmationDetail,
} from "../hooks/sessionUpload";
import { maskSecrets } from "../chat/utils/secretMasking";
import { useSecureChatInput } from "../chat/hooks/useSecureChatInput";
import SecretMaskedNotification from "./chat/SecretMaskedNotification";
import arrowClose from "../icons/arrow-close.svg";
import thumbsDownFilledIcon from "../icons/thumbs-down-filled.svg";
import thumbsDownIcon from "../icons/thumbs-down.svg";
import thumbsUpFilledIcon from "../icons/thumbs-up-filled.svg";
import thumbsUpIcon from "../icons/thumbs-up.svg";
import copyIcon from "../icons/copy.svg";
import downloadIcon from "../icons/download.svg";
import fileIcon from "../icons/file.svg";
import correctIcon from "../icons/correct.svg";
import folderCheckIcon from "../icons/folder-check.svg";
import loaderIcon from "../icons/loader.svg";
import startNewChatIcon from "../icons/StartNewChat.svg";
import plusIcon from "../icons/plus.svg";
import sendIcon from "../icons/send.svg";
// import sendIcon from '../icons/send.svg';
import chatIcon from "../icons/chat.svg";
import timeIcon from "../icons/time.svg";
import { LLMFormProvider, useLLMForm } from "../llm-form-engine";
import { DynamicFormRenderer } from "../llm-form-engine/DynamicFormRenderer";
import { FormMessagePlugin } from "../llm-form-engine/FormMessagePlugin";
import { GlobalMetadataSubmit } from "../llm-form-engine/GlobalMetadataSubmit";
import { isMetadataSingleHiddenOnly } from "../llm-form-engine/streamMetadataDetector";
import { useMetadataFormStore } from "../llm-form-engine/useMetadataFormStore";
import { handleCanvasPayload } from "../mcp/utils/canvasOrchestrator";
import { McpRenderer } from "../mcp/components/McpRenderer";
import {
  useCanvasSessionStore,
  useConversationTitleStore,
  useStrategyFlowStore,
  useTabContentStore,
  useTabUiStore,
} from "../stores";
import { getAssistantMessageCopyText } from "../utils/assistantMessageCopy";
import { validateFiles } from "../utils/validation";
import {
  getInitializingJourneyDocument,
  normalizeStrategyFlowDocument,
} from "../utils/journeyFlowTypes";

import BrainModelMenu from "./BrainModelMenu";
import AppTooltip from "./AppTooltip";
import { LinkCard } from "./chat/LinkCard";
import { MarkdownRenderer } from "./chat/MarkdownRenderer";
import StepsRenderer from "./chat/StepsRenderer";
import ThinkingThread from "./chat/ThinkingThread";

/**
 * Local fallback used when the backend ``/v1/projects/suggest-name`` call
 * fails (network error, LLM unavailable). Picks the first 3 non-stopword
 * tokens from the message and title-cases them — better than dumping the
 * whole prompt, worse than the LLM-suggested name.
 */
function _localFallbackProjectName(message: string): string {
  const stop = new Set([
    "a", "an", "the", "to", "in", "of", "for", "and", "or", "is", "are",
    "be", "by", "on", "at", "how", "what", "why", "where", "with", "this",
    "that", "give", "show", "tell", "do", "can", "you", "i", "me", "my",
    "we", "they", "us", "from", "your", "please",
  ]);
  const words = (message || "").match(/[A-Za-z][A-Za-z0-9-]+/g) || [];
  const kept: string[] = [];
  for (const w of words) {
    if (kept.length >= 3) break;
    if (stop.has(w.toLowerCase())) continue;
    kept.push(w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
  }
  return kept.length > 0 ? kept.join(" ") : "New chat";
}

/**
 * Ask the backend to generate a short, 2-3 word project name from a
 * pivoting chat message. Used by the "Create new project" snap-back
 * action so we don't dump the full prompt into the project_name field.
 * Falls back to a local heuristic if the backend call fails.
 */
async function _suggestProjectName(
  message: string,
  filenames?: string[],
): Promise<string> {
  const seed = (message || "").trim();
  const cleanFilenames = Array.isArray(filenames)
    ? filenames.map((f) => (f || "").trim()).filter(Boolean)
    : [];
  if (!seed && cleanFilenames.length === 0) return "New chat";
  try {
    const res = await authFetch(`${API_BASE_URL}/v1/projects/suggest-name`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: seed,
        ...(cleanFilenames.length > 0 ? { filenames: cleanFilenames } : {}),
      }),
    });
    if (!res.ok) return _localFallbackProjectName(seed);
    const data = (await res.json()) as { project_name?: string };
    const name = (data.project_name || "").trim();
    return name || _localFallbackProjectName(seed);
  } catch {
    return _localFallbackProjectName(seed);
  }
}

function formatVersionDate(dateStr: string): string {
  // Parse date string as UTC - if no timezone indicator, treat as UTC
  // by appending Z to ensure consistent interpretation across browsers
  let d = new Date(dateStr);

  // If the string looks like ISO format without Z, re-parse as UTC
  if (
    dateStr &&
    !dateStr.endsWith("Z") &&
    !dateStr.includes("+") &&
    dateStr.includes("T")
  ) {
    const utcDate = new Date(dateStr + "Z");
    if (!isNaN(utcDate.getTime())) {
      d = utcDate;
    }
  }

  if (isNaN(d.getTime())) {
    return "Invalid date";
  }

  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);
  if (diffHours < 1) return "Just now";
  if (diffHours < 24)
    return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;

  // For older dates, show localized date and time in user's local timezone
  const localDate = d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const localTime = d.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  return `${localDate} at ${localTime}`;
}

const AGENT_OPTIONS: DropdownOption[] = [
  { id: "Agent", label: "Agent", value: "Agent" },
  { id: "Plan", label: "Plan", value: "Plan", disabled: true },
  { id: "Ask", label: "Ask", value: "Ask" },
];



function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function normalizeMessageText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

const COLLAB_CHAT_LOCK_REASON =
  "This chat is collaboration-only. Sending messages is disabled for collab-chat sessions.";
const COLLAB_CHAT_LOCK_PLACEHOLDER =
  "Messaging is disabled for collaboration chat";

function resolveDocExportTool(toolName?: string): "ppt" | "word" | null {
  if (!toolName) return null;
  const lower = toolName.toLowerCase();
  if (/(word|docx|generate-word|generate-doc)/.test(lower)) return "word";
  if (/(ppt|powerpoint|generate-ppt)/.test(lower)) return "ppt";
  return null;
}

function getDocExportThinkingText(toolName?: string): string {
  const exportTool = resolveDocExportTool(toolName);
  if (exportTool === "word") {
    return "Your Document is getting ready. Once it's done, we'll notify you.";
  }
  return "Your PPT is getting ready. Once it's done, we'll notify you.";
}

function getFileTypeLabel(ext: string): string {
  const lower = ext.toLowerCase();
  if (["pdf"].includes(lower)) return "PDF";
  if (["doc", "docx"].includes(lower)) return "Word";
  if (["xls", "xlsx"].includes(lower)) return "Excel";
  if (["ppt", "pptx"].includes(lower)) return "PowerPoint";
  return ext ? ext.toUpperCase() : "File";
}

/** Map artifact type to display label */
function getArtifactTypeLabel(artifactType: string): string {
  const lower = artifactType.toLowerCase();
  if (["ppt", "pptx", "presentation"].includes(lower)) return "PPT";
  if (["docx", "doc", "word"].includes(lower)) return "DOCX";
  if (["pdf"].includes(lower)) return "PDF";
  if (["xlsx", "xls", "excel"].includes(lower)) return "Excel";
  return lower.toUpperCase();
}

function replaceUntilStable(
  input: string,
  pattern: RegExp,
  replacement: string,
): string {
  let prev = input;
  // Defensive cap avoids accidental infinite loops for pathological patterns.
  for (let i = 0; i < 8; i += 1) {
    const next = prev.replace(pattern, replacement);
    if (next === prev) return next;
    prev = next;
  }
  return prev;
}

function sanitizeGuardrailReason(reason: string): string {
  if (!reason) return "";

  // Remove internal score/confidence fragments that should not be user-facing.
  let sanitized = reason;
  sanitized = replaceUntilStable(
    sanitized,
    /\bC\d+\s*=\s*[-+]?\d*\.?\d+\b/gi,
    "",
  );
  sanitized = replaceUntilStable(
    sanitized,
    /\bscore\s*(?:=|:|<|>|<=|>=)\s*[-+]?\d*\.?\d+\b/gi,
    "",
  );
  sanitized = replaceUntilStable(
    sanitized,
    /\bconfidence\s*(?:=|:|<|>|<=|>=)\s*[-+]?\d*\.?\d+\b/gi,
    "",
  );

  // Remove backend implementation/debug details that should not be exposed.
  sanitized = replaceUntilStable(
    sanitized,
    /\bworkflow\s+has\s+only\s+bare\s+chat_id\b\.?/gi,
    "",
  );
  sanitized = replaceUntilStable(
    sanitized,
    /\b[a-z_]+\s*=\s*(?:true|false|null|none|[-+]?\d*\.?\d+)\b:?/gi,
    "",
  );
  sanitized = replaceUntilStable(sanitized, /\bheader\s+reads\b:?/gi, "");
  sanitized = replaceUntilStable(
    sanitized,
    /\btrigger\s+[a-z0-9]+\s*\([^)]*\)/gi,
    "",
  );
  sanitized = replaceUntilStable(sanitized, /\btrigger\s+[a-z0-9]+\b\s*:?/gi, "");

  // Normalize punctuation/spaces after removals.
  sanitized = replaceUntilStable(sanitized, /\s{2,}/g, " ");
  sanitized = replaceUntilStable(sanitized, /\s*\+\s*/g, " ");
  sanitized = replaceUntilStable(sanitized, /\s*[:;]\s*(?=[.,]|$)/g, "");
  sanitized = replaceUntilStable(sanitized, /\s+,/g, ",");
  sanitized = replaceUntilStable(sanitized, /\(\s*\)/g, "");
  sanitized = replaceUntilStable(sanitized, /\s+([.;:])/g, "$1");

  return sanitized.trim();
}

function isWordArtifactType(artifactType: string): boolean {
  const lower = artifactType.toLowerCase();
  return ["doc", "docx", "word"].includes(lower);
}

const VIEWABLE_FILE_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "xlsm",
  "xlsb",
  "csv",
  "ppt",
  "pptx",
  "html",
  "htm",
  "bpmn",
  "txt",
]);

function isViewableFileType(fileType?: string): boolean {
  if (!fileType) return false;
  return VIEWABLE_FILE_EXTENSIONS.has(fileType.toLowerCase());
}

function resolveDocumentViewerMode(fileType?: string): "auto" | "office" {
  return isWordArtifactType(fileType ?? "") ? "office" : "auto";
}

/** Trigger force-download from a URL (fetch → blob → object URL) so file downloads to PC instead of opening in new tab */
async function forceDownloadFromUrl(
  url: string,
  fileName: string,
): Promise<void> {
  const res = await fetch(url, { mode: "cors", credentials: "include" });
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = window.document.createElement("a");
  a.href = blobUrl;
  a.download = fileName;
  a.rel = "noopener noreferrer";
  window.document.body.appendChild(a);
  a.click();
  window.document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

/** Generalized artifact card: supports direct URL (live generation) or MinIO presigned URL (history) */
const ArtifactCard: React.FC<{
  messageId: string;
  fileName: string;
  artifactType: string;
  url?: string;
  minioBucketName?: string;
  documentPath?: string;
  chatSessionId?: string;
  projectId?: string;
}> = ({
  messageId,
  fileName,
  artifactType,
  url,
  minioBucketName,
  documentPath,
  chatSessionId,
  projectId,
}) => {
  const getPresignedArtifactUrl = useGetPresignedArtifactUrl();
  const [downloading, setDownloading] = useState(false);
  const [openingViewer, setOpeningViewer] = useState(false);

  const displayName =
    fileName || `Generated ${getArtifactTypeLabel(artifactType)}`;
  const typeLabel = getArtifactTypeLabel(artifactType);
  const normalizedArtifactType = artifactType.toLowerCase();
  const canViewFile = isViewableFileType(normalizedArtifactType);

  const resolveArtifactUrl = useCallback(async (): Promise<string | null> => {
    if (url) return url;
    if (!minioBucketName || !documentPath || !chatSessionId) return null;

    const { presigned_url } = await getPresignedArtifactUrl({
      chat_id: chatSessionId,
      bucket_name: minioBucketName,
      document_path: documentPath,
      ...(projectId ? { project_id: projectId } : {}),
    });
    return presigned_url;
  }, [
    url,
    minioBucketName,
    documentPath,
    chatSessionId,
    projectId,
    getPresignedArtifactUrl,
  ]);

  const handleDownload = useCallback(async () => {
    setDownloading(true);
    try {
      const downloadUrl = await resolveArtifactUrl();
      if (!downloadUrl) return;
      try {
        await forceDownloadFromUrl(downloadUrl, displayName);
      } catch {
        window.open(downloadUrl, "_blank", "noopener,noreferrer");
      }
    } catch {
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }, [resolveArtifactUrl, url, displayName]);

  const handleCardClick = useCallback(async () => {
    if (!canViewFile) return;
    setOpeningViewer(true);
    try {
      const resolvedUrl = await resolveArtifactUrl();
      if (!resolvedUrl) return;
      if (!chatSessionId) {
        window.open(resolvedUrl, "_blank", "noopener,noreferrer");
        return;
      }
      handleCanvasPayload(chatSessionId, {
        uiKind: "documentViewer",
        id: `mcp-document-viewer-${messageId}`,
        title: displayName,
        tabMode: "new",
        data: {
          label: displayName,
          url: resolvedUrl,
          fileName: displayName,
          fileType: normalizedArtifactType,
          viewer: resolveDocumentViewerMode(normalizedArtifactType),
          downloadUrl: resolvedUrl,
          height: 560,
        },
      });
    } finally {
      setOpeningViewer(false);
    }
  }, [
    canViewFile,
    resolveArtifactUrl,
    chatSessionId,
    messageId,
    displayName,
    normalizedArtifactType,
  ]);

  return (
    <div
      className="app-chat__message app-chat__message--assistant"
      role="article"
      key={messageId}
    >
      <div className={`pptCard ${canViewFile ? "pptCard--with-link" : ""}`}>
        <img src={fileIcon} alt="" width={24} height={24} aria-hidden />
        <div className="pptCard__text">
          <div className="pptTitle">{displayName}</div>
          <div className="pptSub">{typeLabel}</div>
          {canViewFile && (
            <button
              type="button"
              className="fileBubble__link"
              onClick={(e) => {
                e.stopPropagation();
                void handleCardClick();
              }}
              disabled={openingViewer}
            >
              {openingViewer ? "Opening..." : "View file"}
            </button>
          )}
        </div>
        <button
          type="button"
          className={`pptCard__download ${downloading ? "pptCard__download--loading" : ""}`}
          onClick={(e) => {
            e.stopPropagation();
            void handleDownload();
          }}
          disabled={downloading || openingViewer}
        >
          {downloading ? (
            <div className="pptCard__download-loader">
              <div
                className="pptCard__download-spinner"
                role="status"
                aria-label="Downloading"
              />
            </div>
          ) : (
            <img src={downloadIcon} alt="" width={18} height={18} aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
};

/** Backward compatibility: PPT-specific card that calls ArtifactCard */
const _PptArtifactCard: React.FC<{
  messageId: string;
  fileName: string;
  url?: string;
  minioBucketName?: string;
  documentPath?: string;
  chatSessionId?: string;
  projectId?: string;
}> = (props) => <ArtifactCard {...props} artifactType="ppt" />;

/** Single file bubble with download: direct URL or MinIO presigned-url on demand */
const FileBubbleWithDownload: React.FC<{
  file: FileUploadItem;
  chatSessionId?: string;
  projectId?: string;
}> = ({ file: f, chatSessionId, projectId }) => {
  const getPresignedArtifactUrl = useGetPresignedArtifactUrl();
  const [downloading, setDownloading] = useState(false);
  const [openingViewer, setOpeningViewer] = useState(false);

  const hasDirectDownload = Boolean(f.downloadUrl);
  const hasMinioDownload = Boolean(
    f.minioBucketName && f.documentPath && chatSessionId,
  );
  const fileExt = f.fileName.split(".").pop()?.toLowerCase() ?? "";
  const canViewFile = isViewableFileType(fileExt);
  const canViewInDocViewer =
    !f.uploading && (hasDirectDownload || hasMinioDownload);

  const resolveFileUrl = useCallback(async (): Promise<string | null> => {
    if (f.downloadUrl) return f.downloadUrl;
    if (!chatSessionId || !f.minioBucketName || !f.documentPath) return null;

    const { presigned_url } = await getPresignedArtifactUrl({
      chat_id: chatSessionId,
      bucket_name: f.minioBucketName,
      document_path: f.documentPath,
      ...(projectId ? { project_id: projectId } : {}),
    });
    return presigned_url;
  }, [
    f.downloadUrl,
    chatSessionId,
    f.minioBucketName,
    f.documentPath,
    getPresignedArtifactUrl,
    projectId,
  ]);

  const runMinioDownload = useCallback(async () => {
    if (!chatSessionId || !f.minioBucketName || !f.documentPath) return;
    setDownloading(true);
    try {
      const { presigned_url } = await getPresignedArtifactUrl({
        chat_id: chatSessionId,
        bucket_name: f.minioBucketName,
        document_path: f.documentPath,
        ...(projectId ? { project_id: projectId } : {}),
      });
      window.open(presigned_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.warn("[FileBubbleWithDownload] Download failed:", err);
    } finally {
      setDownloading(false);
    }
  }, [
    chatSessionId,
    projectId,
    f.minioBucketName,
    f.documentPath,
    getPresignedArtifactUrl,
  ]);

  const handleMinioDownload = useCallback(() => {
    void runMinioDownload();
  }, [runMinioDownload]);

  const handleViewFile = useCallback(async () => {
    if (!canViewInDocViewer || !canViewFile) return;

    setOpeningViewer(true);
    try {
      const resolvedUrl = await resolveFileUrl();
      if (!resolvedUrl) return;
      if (!chatSessionId) {
        window.open(resolvedUrl, "_blank", "noopener,noreferrer");
        return;
      }

      handleCanvasPayload(chatSessionId, {
        uiKind: "documentViewer",
        id: `mcp-document-viewer-upload-${Date.now()}`,
        title: f.fileName,
        tabMode: "new",
        data: {
          label: f.fileName,
          url: resolvedUrl,
          fileName: f.fileName,
          fileType: fileExt,
          viewer: resolveDocumentViewerMode(fileExt),
          downloadUrl: resolvedUrl,
          height: 560,
        },
      });
    } catch (err) {
      console.warn("[FileBubbleWithDownload] View failed:", err);
    } finally {
      setOpeningViewer(false);
    }
  }, [
    canViewFile,
    canViewInDocViewer,
    resolveFileUrl,
    chatSessionId,
    f.fileName,
    fileExt,
  ]);

  return (
    <div
      className={`fileBubble ${canViewFile && canViewInDocViewer ? "fileBubble--with-link" : ""}`}
      key={`${f.fileName}`}
    >
      <img
        className="fileBubble__icon"
        src={fileIcon}
        alt=""
        width={24}
        height={24}
        aria-hidden
      />
      <div className="fileBubble__meta">
        <span className="fileBubble__name">{f.fileName}</span>
        {f.uploading ? (
          <span className="fileBubble__status">Capturing...</span>
        ) : (
          <span className="fileBubble__type">
            {getFileTypeLabel(f.fileName.split(".").pop() || "")}
          </span>
        )}
        {canViewFile && canViewInDocViewer && (
          <button
            type="button"
            className="fileBubble__link"
            onClick={(e) => {
              e.stopPropagation();
              void handleViewFile();
            }}
            disabled={openingViewer}
          >
            {openingViewer ? "Opening..." : "View file"}
          </button>
        )}
      </div>
      {hasDirectDownload && (
        <button
          type="button"
          className="fileBubble__download"
          aria-label={`Download ${f.fileName}`}
          onClick={async (e) => {
            e.stopPropagation();
            if (f.downloadUrl) {
              try {
                await forceDownloadFromUrl(f.downloadUrl, f.fileName);
              } catch {
                window.open(f.downloadUrl, "_blank", "noopener,noreferrer");
              }
            }
          }}
        >
          <img src={downloadIcon} alt="" width={18} height={18} aria-hidden />
        </button>
      )}
      {hasMinioDownload && !hasDirectDownload && (
        <button
          type="button"
          className="fileBubble__download"
          aria-label={`Download ${f.fileName}`}
          disabled={downloading}
          onClick={(e) => {
            e.stopPropagation();
            handleMinioDownload();
          }}
        >
          {downloading ? (
            <img
              src={loaderIcon}
              alt=""
              width={18}
              height={18}
              aria-hidden
              className="spin"
            />
          ) : (
            <img src={downloadIcon} alt="" width={18} height={18} aria-hidden />
          )}
        </button>
      )}
    </div>
  );
};

interface ChatPanelProps {
  messages: ChatMessage[];
  isLoading?: boolean;
  isStreaming?: boolean;
  activeStreams?: number;
  onSendMessage?: (
    content: string,
    model?: string,
    options?: {
      askMode?: boolean | null;
      guardrailsConfirmed?: boolean;
      resetContext?: boolean;
    },
  ) => Promise<void>;
  onCloseChat?: () => void;
  onMetadataSubmit?: (messageId: string) => void;
  projectId?: string;
  chatSessionId?: string;
  onAddFileUploadMessages?: (
    files: File[],
    content?: string,
    isInitialCombined?: boolean,
  ) => void;
  startTextStreamOnly?: (
    content: string,
    onStreamComplete?: () => void,
    options?: {
      askMode?: boolean | null;
      guardrailsConfirmed?: boolean;
      resetContext?: boolean;
    },
  ) => void;
  onStartUploadStream?: (options?: {
    askMode?: boolean | null;
    model?: string;
  }) => void;
  processSSEMessage?: (event: import("../hooks/useSSE").SSEMessage) => void;
  clearUploadStreaming?: () => void;
  onDiscardUploadStream?: () => void;
  onFailUploadStream?: (errorMessage?: string) => void;
  onAppendPPTArtifact?: (presignedUrl: string, key?: string) => void;
  onAddUserMessageOnly?: (content: string) => void;
  onAddAssistantMessageOnly?: (content: string) => void;
  isAgentCreationTab?: boolean;
  /** Custom empty-state content rendered in the messages area when there are no messages (used by agent preview). */
  previewEmptyState?: React.ReactNode;
  /** Agent selected on the home page or restored from history; seeds the Agent dropdown in the playground */
  initialAgent?: string;
  /** Model selected on the home page; seeds the BrainModelMenu in the playground */
  initialModel?: string;
  /** Canvas read-only mode: block all chat interactions. */
  isReadOnly?: boolean;
}

/**
 * Chat Panel Component
 *
 * Right panel with:
 * - Session messages with streaming support
 * - Auto-scroll behavior
 * - Typing indicator
 * - Formatted message rendering (headings, lists, phases)
 * - Disabled input during loading
 */
// Inner component that uses the hook (must be inside LLMFormProvider)
const ChatPanelContent: React.FC<ChatPanelProps> = ({
  messages,
  isLoading = false,
  isStreaming: isStreamingProp = false,
  activeStreams: activeStreamsProp = 0,
  onSendMessage,
  onCloseChat,
  onMetadataSubmit,
  projectId,
  chatSessionId,
  onAddFileUploadMessages,
  startTextStreamOnly,
  onStartUploadStream,
  processSSEMessage,
  clearUploadStreaming,
  onDiscardUploadStream,
  onFailUploadStream,
  onAppendPPTArtifact,
  onAddUserMessageOnly,
  onAddAssistantMessageOnly,
  isAgentCreationTab = false,
  previewEmptyState,
  initialAgent,
  initialModel,
  isReadOnly = false,
}) => {
  // 🔥 CRITICAL: Hook is called inside LLMFormProvider context
  const { state: formState } = useLLMForm();
  const {
    values: metadataFormValues,
    getPersistedValues,
    hydratePersistedValues,
    reset,
  } = useMetadataFormStore();
  const setConversationTitle = useConversationTitleStore(
    (s) => s.setConversationTitle,
  );
  const renameChatSession = useRenameChatSession();
  const markChatUpdated = useEntitySyncStore((s) => s.markChatUpdated);
  const strategyFlowDocument = useStrategyFlowStore((s) => s.document);
  const tabChatType = useTabContentStore((state) =>
    chatSessionId
      ? (state.contentByChatId[chatSessionId]?.chatType ?? null)
      : null,
  );
  const setDocument = useStrategyFlowStore((s) => s.setDocument);
  const updateDocument = useStrategyFlowStore((s) => s.updateDocument);
  const storeDocument = strategyFlowDocument;
  const storeDocumentRef = useRef(storeDocument);
  storeDocumentRef.current = storeDocument;
  const [pptErrorToast, setPptErrorToast] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [toolLockToast, setToolLockToast] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [copyToast, setCopyToast] = useState<{
    title: string;
    message: string;
    variant: "success" | "error" | "info";
  } | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [, setChatContextBoundaryMessageId] = useState<string | null>(null);
  const [chatContextBoundaryUiMessageId, setChatContextBoundaryUiMessageId] =
    useState<string | null>(null);
  // Maps chatSessionId → the UI message ID the user last set as boundary in this
  // page session. Used to restore the correct button state when coming back to a
  // cached session whose messages still carry temporary frontend IDs.
  const boundaryUiIdCacheRef = useRef<Record<string, string>>({});
  // Always-current snapshot of the messages prop, readable inside async callbacks
  // without adding messages to effect/callback dependency arrays.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const [chatContextUpdatingMessageId, setChatContextUpdatingMessageId] =
    useState<string | null>(null);
  const [contextActionToast, setContextActionToast] = useState<{
    messageId: string;
    type: "added" | "removed";
  } | null>(null);
  const contextActionToastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copySuccessTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  useEffect(() => {
    return () => {
      if (contextActionToastTimeoutRef.current) {
        clearTimeout(contextActionToastTimeoutRef.current);
        contextActionToastTimeoutRef.current = null;
      }
    };
  }, []);
  /** Local-only feedback until feedback API exists: 'up' | 'down' per assistant message id */
  const [thumbVoteByMessageId, setThumbVoteByMessageId] = useState<
    Record<string, "up" | "down">
  >({});
  const [activeToolLock, setActiveToolLock] = useState<{
    messageId: string;
    toolName: string;
  } | null>(null);
  const [isThinkingFromTools, setIsThinkingFromTools] = useState(false);
  const [isDocExportThinking, setIsDocExportThinking] = useState(false);
  const [thinkingLoaderText, setThinkingLoaderText] = useState("Thinking...");
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [versions, setVersions] = useState<JourneyVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  const journeyId = useCanvasSessionStore((s) => s.journeyId);
  const getJourneyVersions = useGetJourneyVersions();
  const getJourneyVersion = useGetJourneyVersion();
  const getChatSessionHistory = useGetChatSessionHistory();
  const addChatHistoryProjectContext = useAddChatHistoryProjectContext();
  const removeChatHistoryProjectContext = useRemoveChatHistoryProjectContext();
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(
    null,
  );
  // Ref so event listeners always read the latest value without re-subscribing
  const showVersionHistoryRef = useRef(false);
  showVersionHistoryRef.current = showVersionHistory;

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevScrollSessionRef = useRef<string | undefined>(undefined);

  const {
    displayValue: inputText,
    setDisplayValue: setInputText,
    resolveBeforeSend: resolveInputForSend,
    reset: resetInputText,
    notification: secretNotification,
    dismissNotification: dismissSecretNotification,
  } = useSecureChatInput("");
  // Stable refs so the llm-system-event listener doesn't need inputText in its deps.
  // Avoids the race where the listener is torn down/re-added right as SSE events arrive.
  const inputTextRef = useRef(inputText);
  inputTextRef.current = inputText;
  const resolveInputForSendRef = useRef(resolveInputForSend);
  resolveInputForSendRef.current = resolveInputForSend;

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedAgent, setSelectedAgent] = useState(initialAgent || "Ask");
  const initializedAgentForChatRef = useRef<string | null>(null);
  const [selectedModel, setSelectedModel] = useState(initialModel || "auto");
  const [intelligentDigitalBrain, setIntelligentDigitalBrain] = useState(false);
  const [reinventionBrain, setReinventionBrain] = useState(true);
  const [customEventMessagesByChat, setCustomEventMessagesByChat] = useState<
    Record<string, { id: string; content: string; timestamp: number }[]>
  >({});
  type ContextSwitchWarning = {
    id: string;
    warningMessage: string;
    originalMessage: string;
    reason: string;
    confirmationCode?:
      | "context_switch_confirmation_required"
      | "confidential_confirmation_required";
    /** Action chips the backend wants rendered. Defaults to ["yes","no"] for
     * legacy confirmations; project-scoped context switches send
     * ["snap_back","new_chat"] which renders the Phase 3 two-button card. */
    actions?: string[];
    /** Optional rule name the backend emitted (e.g. "prompt_context_switch").
     * Forwarded back to the snap-back endpoint for the audit row. */
    rule?: string;
    files?: File[];
    declined?: boolean;
    confirmed?: boolean;
    createdAt: number;
  };
  const [contextSwitchWarnings, setContextSwitchWarnings] = useState<
    ContextSwitchWarning[]
  >([]);
  const [contextSelectionHistory, setContextSelectionHistory] = useState<
    Array<{ id: string; label: string; timestamp: number }>
  >([]);

  // Listen for guardrails confirmation events dispatched by ``sessionUpload``
  // (Home-bootstrap path uses ``useSession`` which can't push warnings into
  // ChatPanel state directly). The 409 confidential / context-switch
  // confirmation body is converted into the same ContextSwitchWarning shape
  // pushed by ChatPanel's own ``uploadFiles`` catch — so the existing
  // render logic (Yes/No card, Snap back / Create new project card) takes
  // over without further changes.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<GuardrailsUploadConfirmationDetail>)
        .detail;
      if (!detail) return;
      setContextSwitchWarnings((prev) => [
        ...prev,
        {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          warningMessage: detail.message,
          originalMessage: detail.originalMessage,
          reason: detail.reason,
          confirmationCode: detail.confirmationCode,
          actions: detail.actions,
          rule: detail.rule,
          files: detail.files,
          createdAt: Date.now(),
        },
      ]);
    };
    window.addEventListener(GUARDRAILS_UPLOAD_CONFIRMATION_EVENT, handler);
    return () => {
      window.removeEventListener(
        GUARDRAILS_UPLOAD_CONFIRMATION_EVENT,
        handler,
      );
    };
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Used by the Phase 4 "Open new chat" snap-back action: creates a brand-new
  // project (with metadata derived from the pivoting message), then a new
  // chat session linked to that project, then navigates the user into it.
  // ``useCreateProject`` does NOT auto-create a chat session — the response's
  // ``chat_sessions`` array is empty unless we explicitly pass a
  // chat_session_id during creation, so we chain a separate create-session
  // call instead.
  const navigate = useNavigate();
  const createProject = useCreateProject();
  const createChatSession = useCreateChatSession();
  const ensureTabUi = useTabUiStore((s) => s.ensureTabUi);
  const setChatInputDraft = useTabUiStore((s) => s.setChatInputDraft);
  const getChatInputDraft = useTabUiStore((s) => s.getChatInputDraft);
  const setTabSelectedAgent = useTabUiStore((s) => s.setSelectedAgent);
  const getTabSelectedAgent = useTabUiStore((s) => s.getSelectedAgent);
  const getMetadataFormValues = useTabContentStore(
    (s) => s.getMetadataFormValues,
  );
  const setMetadataFormValues = useTabContentStore(
    (s) => s.setMetadataFormValues,
  );

  useEffect(() => {
    if (!chatSessionId) {
      resetInputText();
      return;
    }
    ensureTabUi(chatSessionId);
    setInputText(getChatInputDraft(chatSessionId));
  }, [
    chatSessionId,
    ensureTabUi,
    getChatInputDraft,
    resetInputText,
    setInputText,
  ]);

  // Persist the masked draft, never the raw text. `inputText` is always the
  // post-mask string from the secure input hook.
  useEffect(() => {
    if (!chatSessionId) return;
    setChatInputDraft(chatSessionId, inputText);
  }, [chatSessionId, inputText, setChatInputDraft]);

  useEffect(() => {
    const nextAgent = initialAgent?.trim() || "Ask";
    if (!chatSessionId) {
      setSelectedAgent(nextAgent);
      initializedAgentForChatRef.current = null;
      return;
    }

    // Initialize only once per chat session to avoid mid-conversation
    // mode flips from external state refreshes.
    if (initializedAgentForChatRef.current === chatSessionId) {
      return;
    }

    const persistedAgent = getTabSelectedAgent(chatSessionId)?.trim();
    setSelectedAgent(persistedAgent || nextAgent);
    initializedAgentForChatRef.current = chatSessionId;
  }, [chatSessionId, initialAgent, getTabSelectedAgent]);

  useEffect(() => {
    if (!chatSessionId) {
      return;
    }
    setTabSelectedAgent(chatSessionId, selectedAgent);
  }, [chatSessionId, selectedAgent, setTabSelectedAgent]);

  useEffect(() => {
    if (!chatSessionId) {
      reset();
      return;
    }

    hydratePersistedValues(getMetadataFormValues(chatSessionId));
  }, [chatSessionId, getMetadataFormValues, hydratePersistedValues, reset]);

  useEffect(() => {
    if (!chatSessionId) {
      return;
    }

    setMetadataFormValues(chatSessionId, getPersistedValues());
  }, [
    chatSessionId,
    metadataFormValues,
    getPersistedValues,
    setMetadataFormValues,
  ]);

  // Check if there's a streaming message (from prop or message state)
  const isStreaming =
    activeStreamsProp > 0 ||
    isStreamingProp ||
    messages.some((msg) => msg.isStreaming && msg.role === "assistant");

  // Use only the authoritative stream count for disabling input controls;
  // `isStreaming` above also includes stale per-message flags which can lag behind.
  const isActivelyStreaming = activeStreamsProp > 0 || isStreamingProp;

  // Track ConversationTitle detection (once per session); reset when session changes so new chat can set title
  const conversationTitleDetectedRef = useRef(false);
  useEffect(() => {
    conversationTitleDetectedRef.current = false;
  }, [chatSessionId]);

  // Handle ConversationTitle detection: set tab title; only replace canvas doc when we don't have data yet (retain until next emit)
  const handleConversationTitleDetected = useCallback(
    (title: string) => {
      if (conversationTitleDetectedRef.current) return;
      conversationTitleDetectedRef.current = true;

      setConversationTitle(title, chatSessionId);

      // Persist to backend and notify sidebar so "Untitled" becomes the real title
      if (chatSessionId) {
        renameChatSession(chatSessionId, { title }).catch(() => {
          /* best-effort */
        });
        markChatUpdated({ chatId: chatSessionId, title, kind: "renamed" });
      }
      const current = storeDocumentRef.current;
      const hasCanvasData =
        current != null &&
        (current.steps?.length > 0 || (current.phases?.length ?? 0) > 0);
      if (hasCanvasData) {
        updateDocument((prev) =>
          prev
            ? {
                ...prev,
                workflow: {
                  ...prev.workflow,
                  id: prev.workflow?.id ?? "workflow",
                  title,
                },
              }
            : prev,
        );
      } else {
        setDocument(getInitializingJourneyDocument(title));
      }
    },
    [
      setConversationTitle,
      chatSessionId,
      setDocument,
      updateDocument,
      renameChatSession,
      markChatUpdated,
    ],
  );

  useEffect(() => {
    const handleConversationTitleEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{
        title?: string;
        chatSessionId?: string;
      }>;
      const targetChatSessionId = customEvent.detail?.chatSessionId;
      if (
        targetChatSessionId != null &&
        chatSessionId != null &&
        targetChatSessionId !== chatSessionId
      ) {
        return;
      }
      const title = customEvent.detail?.title?.trim();
      if (!title) return;
      handleConversationTitleDetected(title);
    };

    window.addEventListener(
      "conversation-title-detected",
      handleConversationTitleEvent,
    );
    return () => {
      window.removeEventListener(
        "conversation-title-detected",
        handleConversationTitleEvent,
      );
    };
  }, [handleConversationTitleDetected, chatSessionId]);

  // Global thinking loader when Generate PPT (or other tools) is running
  useEffect(() => {
    const start = (event: Event) => {
      const detail = (event as CustomEvent<ChatScopedEventDetail>).detail;
      if (!isEventForActiveChat(detail?.chatSessionId, chatSessionId)) return;
      const docExportTool = resolveDocExportTool(detail?.toolName);
      setIsThinkingFromTools(true);
      setIsDocExportThinking(docExportTool != null);
      if (docExportTool) {
        setThinkingLoaderText(getDocExportThinkingText(detail?.toolName));
      }
    };
    const stop = (event: Event) => {
      const detail = (event as CustomEvent<ChatScopedEventDetail>).detail;
      if (!isEventForActiveChat(detail?.chatSessionId, chatSessionId)) return;
      setIsThinkingFromTools(false);
      setIsDocExportThinking(false);
    };
    window.addEventListener("assistant-thinking-start", start);
    window.addEventListener("assistant-thinking-stop", stop);
    return () => {
      window.removeEventListener("assistant-thinking-start", start);
      window.removeEventListener("assistant-thinking-stop", stop);
    };
  }, [chatSessionId]);

  useEffect(() => {
    return () => {
      if (copySuccessTimeoutRef.current) {
        clearTimeout(copySuccessTimeoutRef.current);
      }
    };
  }, []);

  const formatThinkingLoaderLabel = useCallback(
    (eventStatus: unknown): string => {
      if (typeof eventStatus !== "string" || !eventStatus.trim()) {
        return "Thinking...";
      }
      const t = eventStatus.trim();
      if (t.endsWith("...") || t.endsWith("…")) {
        return t;
      }
      return `${t}...`;
    },
    [],
  );

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<
        Record<string, unknown> & {
          chatSessionId?: string;
          event?: string;
          eventStatus?: string;
        }
      >;
      const d = ev.detail;
      if (!d) return;
      if (
        d.chatSessionId != null &&
        chatSessionId != null &&
        d.chatSessionId !== chatSessionId
      ) {
        return;
      }
      if (d.event !== "agent_activity") return;
      if (isDocExportThinking) return;
      setThinkingLoaderText(formatThinkingLoaderLabel(d.eventStatus));
    };
    window.addEventListener("llm-system-event", handler);
    return () => window.removeEventListener("llm-system-event", handler);
  }, [chatSessionId, formatThinkingLoaderLabel, isDocExportThinking]);

  // Auto-trigger PPT generation when IH signals a completed generate_ppt task.
  // Reuses the manual "Generate PPT" button path (same /v1/tools/invoke call,
  // loading indicator, artifact tile and error toast) — no user click required.
  const autoPptInFlightRef = useRef(false);
  useEffect(() => {
    autoPptInFlightRef.current = false;
  }, [chatSessionId]);

  // Guardrails: surface context-switch / confidential warnings emitted by the LLM.
  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<
        Record<string, unknown> & {
          chatSessionId?: string;
          event?: string;
          message?: string;
          original_message?: string;
          reason?: string;
          confirmationCode?:
            | "context_switch_confirmation_required"
            | "confidential_confirmation_required";
          actions?: string[];
          rule?: string;
          files?: File[];
        }
      >;
      const d = ev.detail;
      if (!d) return;
      if (
        d.chatSessionId != null &&
        chatSessionId != null &&
        d.chatSessionId !== chatSessionId
      ) {
        return;
      }
      if (d.event !== "context_switch_warning") return;
      const warningMessage =
        typeof d.message === "string" && d.message.trim()
          ? d.message.trim()
          : "This appears to be a context switch. Proceeding may ignore previous context.";
      const originalMessage =
        typeof d.original_message === "string" && d.original_message.trim()
          ? d.original_message.trim()
          : resolveInputForSendRef.current(inputTextRef.current).trim();
      const reason = typeof d.reason === "string" ? d.reason : "";
      const incomingActions = Array.isArray(d.actions)
        ? d.actions.filter((a): a is string => typeof a === "string")
        : undefined;
      setContextSwitchWarnings((prev) => [
        ...prev,
        {
          id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          warningMessage,
          originalMessage,
          reason,
          confirmationCode:
            d.confirmationCode === "confidential_confirmation_required"
              ? "confidential_confirmation_required"
              : d.confirmationCode === "context_switch_confirmation_required"
                ? "context_switch_confirmation_required"
                : undefined,
          actions: incomingActions,
          rule: typeof d.rule === "string" ? d.rule : undefined,
          files: Array.isArray(d.files) ? (d.files as File[]) : undefined,
          createdAt: Date.now(),
        },
      ]);
    };
    window.addEventListener("llm-system-event", handler);
    return () => window.removeEventListener("llm-system-event", handler);
  }, [chatSessionId]);

  useEffect(() => {
    const handler = (e: Event) => {
      const ev = e as CustomEvent<
        Record<string, unknown> & {
          chatSessionId?: string;
          event?: string;
          eventName?: string;
          tool_name?: string;
        }
      >;
      const d = ev.detail;
      // Other system_generated events key off `event`; accept either for resilience.
      const eventName = d?.event ?? d?.eventName;
      if (!d || eventName !== "auto_generate_ppt") return;
      if (
        d.chatSessionId != null &&
        chatSessionId != null &&
        d.chatSessionId !== chatSessionId
      ) {
        return;
      }
      if (!chatSessionId || autoPptInFlightRef.current) return;

      const toolName =
        typeof d.tool_name === "string" && d.tool_name.trim()
          ? d.tool_name
          : "generate-ppt";

      autoPptInFlightRef.current = true;
      emitAssistantThinkingStart(chatSessionId, { toolName });
      void (async () => {
        try {
          const params = new URLSearchParams();
          params.set("tool_name", toolName);
          params.set("chat_id", chatSessionId);
          if (projectId) params.set("project_id", projectId);
          const url = `${API_BASE_URL}/v1/tools/invoke?${params.toString()}`;
          const res = await authFetch(url, { method: "POST" });
          if (!res.ok) {
            setPptErrorToast({ title: "Error", message: "Failed to generate PPT" });
            return;
          }
          const data = (await res.json()) as {
            presigned_url?: string;
            presignedUrl?: string;
            key?: string;
            tools_response?: { key?: string };
          };
          const presignedUrl = data?.presigned_url ?? data?.presignedUrl;
          const key = data?.key ?? data?.tools_response?.key;
          if (presignedUrl && onAppendPPTArtifact) {
            onAppendPPTArtifact(presignedUrl, key);
          } else {
            setPptErrorToast({ title: "Error", message: "Failed to generate PPT" });
          }
        } catch {
          setPptErrorToast({ title: "Error", message: "Failed to generate PPT" });
        } finally {
          emitAssistantThinkingStop(chatSessionId, { toolName });
          autoPptInFlightRef.current = false;
        }
      })();
    };
    window.addEventListener("llm-system-event", handler);
    return () => window.removeEventListener("llm-system-event", handler);
  }, [chatSessionId, projectId, onAppendPPTArtifact]);

  const prevActiveStreamsRef = useRef<number>(0);
  useEffect(() => {
    if (
      prevActiveStreamsRef.current === 0 &&
      activeStreamsProp > 0 &&
      !isDocExportThinking
    ) {
      setThinkingLoaderText("Thinking...");
    }
    prevActiveStreamsRef.current = activeStreamsProp;
  }, [activeStreamsProp, isDocExportThinking]);

  useEffect(() => {
    if (activeStreamsProp === 0 && !isThinkingFromTools) {
      setThinkingLoaderText("Thinking...");
    }
  }, [activeStreamsProp, isThinkingFromTools]);

  useEffect(() => {
    setThinkingLoaderText("Thinking...");
  }, [chatSessionId]);

  useEffect(() => {
    setContextSwitchWarnings([]);
    setContextSelectionHistory([]);
  }, [chatSessionId]);

  // Fix 3: reset version panel when switching tabs
  useEffect(() => {
    setShowVersionHistory(false);
  }, [chatSessionId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;

    // Fix 1 + 2: while version list is visible don't touch the chat scroll at all
    if (showVersionHistory) return;

    // Detect tab/session switch — snap instantly so it doesn't look like the chat is loading
    const isSessionSwitch = prevScrollSessionRef.current !== chatSessionId;
    prevScrollSessionRef.current = chatSessionId;

    const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
      container.scrollTo({
        top: container.scrollHeight,
        behavior,
      });
    };

    scrollToBottom(isSessionSwitch ? "auto" : "smooth");

    // Also scroll when streaming (follow bottom during chunks) — but only if user is already near bottom,
    // so when thinking loader is showing the user can scroll up without being pulled back down
    const NEAR_BOTTOM_PX = 100;
    if (isStreaming) {
      const id = setInterval(() => {
        const { scrollTop, scrollHeight, clientHeight } = container;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
        if (distanceFromBottom <= NEAR_BOTTOM_PX) {
          scrollToBottom("smooth");
        }
      }, 120);
      return () => clearInterval(id);
    }
    return undefined;
  }, [messages, isStreaming, chatSessionId, showVersionHistory, contextSwitchWarnings]);

  // const handleRefreshChat = () => {
  // Refresh chat logic - can be wired to reset/refresh session if needed
  // TODO: Implement refresh logic if needed
  // };

  // const handleCloseChat = () => {
  //   onCloseChat?.();
  // };

  const isCollabChat = tabChatType === "collab-chat";
  const isChatMessageSendBlocked = isReadOnly || isCollabChat;
  const hasProjectCreated = Boolean(projectId);
  const _hasProjectContextBinding = Boolean(projectId && chatSessionId);

  useEffect(() => {
    setChatContextBoundaryMessageId(null);
    setChatContextBoundaryUiMessageId(null);
    setChatContextUpdatingMessageId(null);

    if (!chatSessionId || !projectId) return;

    // Restore the persisted boundary from the history response (boundary_message_id is
    // included directly so no separate chat-boundary API call is needed).
    void getChatSessionHistory(chatSessionId).then((historyResult) => {
      const boundaryId = historyResult.boundary_message_id;
      if (!boundaryId) return;

      // If the DB UUID directly matches a loaded message (API-loaded session
      // with real UUIDs), use it straight away.
      const directMatch = messagesRef.current.some((m) => m.id === boundaryId);
      if (directMatch) {
        setChatContextBoundaryMessageId(boundaryId);
        setChatContextBoundaryUiMessageId(boundaryId);
        return;
      }

      // Messages still have temporary frontend IDs (cached live-stream path).
      // Use the UI ID recorded when the user first clicked the button in this
      // page session (covers same-tab navigation within seconds).
      const cachedUiId = boundaryUiIdCacheRef.current[chatSessionId];
      if (cachedUiId) {
        setChatContextBoundaryMessageId(boundaryId);
        setChatContextBoundaryUiMessageId(cachedUiId);
        return;
      }

      // Fresh page load: resolve temp-ID → DB-UUID mapping by position.
      setChatContextBoundaryMessageId(boundaryId);
      const dbAssistants = (historyResult.messages ?? []).filter(
        (m) => m.role === "assistant" && isUuid(m.message_id),
      );
      const boundaryIndex = dbAssistants.findIndex(
        (m) => m.message_id === boundaryId,
      );
      if (boundaryIndex < 0) return;
      const uiAssistants = messagesRef.current.filter(
        (m) => m.role === "assistant",
      );
      const uiMsg = uiAssistants[boundaryIndex];
      if (uiMsg) {
        setChatContextBoundaryUiMessageId(uiMsg.id);
        boundaryUiIdCacheRef.current[chatSessionId] = uiMsg.id;
      }
    });
  }, [chatSessionId, projectId, getChatSessionHistory]);

  useEffect(() => {
    const handleBoundaryRemoved = (e: Event) => {
      const detail = (e as CustomEvent<{ chatSessionId: string; projectId: string }>).detail;
      if (!detail?.chatSessionId) return;
      if (detail.chatSessionId === chatSessionId) {
        setChatContextBoundaryMessageId(null);
        setChatContextBoundaryUiMessageId(null);
        delete boundaryUiIdCacheRef.current[detail.chatSessionId];
      }
    };
    window.addEventListener("project-context-boundary-removed", handleBoundaryRemoved);
    return () => window.removeEventListener("project-context-boundary-removed", handleBoundaryRemoved);
  }, [chatSessionId]);

  const resolvePersistedBoundaryMessageId = useCallback(
    async (assistantMsg: ChatMessage): Promise<string | null> => {
      if (!chatSessionId) return null;
      if (assistantMsg.id && isUuid(assistantMsg.id)) {
        return assistantMsg.id;
      }

      // Message has a temporary frontend ID (e.g. "assistant-1706000000000") — it is
      // a freshly streamed message whose DB UUID was never pushed back to the UI.
      const history = await getChatSessionHistory(chatSessionId);
      const assistantHistory = history.messages.filter(
        (message) => message.role === "assistant" && isUuid(message.message_id),
      );
      if (assistantHistory.length === 0) {
        return null;
      }

      // 1. Match by position: the clicked assistant message's index among the UI's
      //    assistant messages corresponds to the same index in the persisted
      //    assistant history (both ordered chronologically). This preserves the
      //    user's intent of "use THIS message as the boundary" — critical for
      //    older messages where content matches multiple rows or where the user
      //    explicitly wants an earlier message even though a newer one exists.
      const uiAssistantMessages = messages.filter((m) => m.role === "assistant");
      const clickedIndex = uiAssistantMessages.findIndex(
        (m) => m.id === assistantMsg.id,
      );
      if (clickedIndex >= 0 && clickedIndex < assistantHistory.length) {
        return assistantHistory[clickedIndex].message_id;
      }

      // 2. Try exact content match (most reliable when content is available).
      const targetText = normalizeMessageText(
        getAssistantMessageCopyText(assistantMsg),
      );
      const contentMatches =
        targetText.length > 0
          ? assistantHistory.filter(
              (message) =>
                normalizeMessageText(message.content ?? "") === targetText,
            )
          : [];

      if (contentMatches.length > 0) {
        return contentMatches[contentMatches.length - 1].message_id;
      }

      // 3. For a fresh streaming message, the correct DB entry is always the MOST
      //    RECENT one.  Timestamp-based nearest-match is intentionally avoided here
      //    because assistantMsg.timestamp captures when streaming STARTED while the
      //    DB created_at is set when the message is SAVED (after streaming ends).
      //    This delta causes the second-to-last message to be picked instead.
      const lastAssistantMessage = assistantHistory[assistantHistory.length - 1];
      return lastAssistantMessage?.message_id ?? null;
    },
    [chatSessionId, getChatSessionHistory, messages],
  );

  const getLatestAskCanvasMarkdownFromHistory = useCallback(async () => {
    if (!chatSessionId) return null;

    try {
      const history = await getChatSessionHistory(chatSessionId);
      const historyMsgs = history.messages ?? [];

      for (let i = historyMsgs.length - 1; i >= 0; i--) {
        const msg = historyMsgs[i];
        const mcpRaw = (msg["mcp-ui"] ?? msg.mcp_ui ?? "").trim();
        if (!mcpRaw) continue;

        try {
          const parsed = JSON.parse(mcpRaw) as {
            uiKind?: string;
            title?: string;
            data?: { markdown?: string };
          };
          const md = parsed.data?.markdown;
          if (parsed.uiKind !== "mdRenderer" || typeof md !== "string") {
            continue;
          }
          const markdown = md.trim();
          if (!markdown) continue;

          return {
            title: (parsed.title || "").trim() || "Canvas Document",
            markdown,
          };
        } catch {
          // Ignore malformed MCP payloads and keep scanning older rows.
        }
      }
    } catch (error) {
      console.warn("Failed to load ask-mode markdown from history", error);
    }

    return null;
  }, [chatSessionId, getChatSessionHistory]);

  const extractContextDescriptionFromMarkdown = useCallback(
    (markdown: string): string | undefined => {
      const lines = markdown.split("\n");
      const metadataLineRegex = /^(project\s*name|project\s*id|status)\s*:/i;
      const stripProjectIdFragments = (value: string): string =>
        value
          // Remove parenthesized project-id fragments, e.g. "(Project ID: PR_123)".
          .replace(/\(\s*project\s*id\s*:[^)]+\)/gi, "")
          // Remove inline project-id fragments, e.g. "Project ID: PR_123".
          .replace(/\bproject\s*id\s*:\s*[^,.;)\]\n]+/gi, "")
          .replace(/\s{2,}/g, " ")
          .replace(/\s+([,.;:)])/g, "$1")
          .trim();
      const isHeadingLine = (line: string) => /^#{1,6}\s+/.test(line.trim());
      const normalizeLineText = (line: string) =>
        line
          .replace(/<[^>]+>/g, " ")
          .replace(/\*\*/g, "")
          .replace(/[*_`~]/g, "")
          .replace(/\[(.*?)\]\((.*?)\)/g, "$1")
          .replace(/\s+/g, " ")
          .trim();
      const isMetadataLine = (line: string) => {
        const normalized = normalizeLineText(line);
        return metadataLineRegex.test(normalized);
      };
      const normalizeHeading = (line: string) =>
        line
          .replace(/^#{1,6}\s+/, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/[*_`~]/g, "")
          .trim()
          .toLowerCase();

      const overviewHeadingIdx = lines.findIndex((line) => {
        if (!isHeadingLine(line)) return false;
        return normalizeHeading(line).includes("overview");
      });

      const scanStart = overviewHeadingIdx >= 0 ? overviewHeadingIdx + 1 : 0;
      const paragraphLines: string[] = [];
      let inParagraph = false;

      for (let i = scanStart; i < lines.length; i++) {
        const line = lines[i].trim();

        if (overviewHeadingIdx >= 0 && isHeadingLine(lines[i])) {
          break;
        }
        if (!line) {
          if (inParagraph) break;
          continue;
        }
        if (isHeadingLine(lines[i])) {
          continue;
        }
        if (isMetadataLine(line)) {
          continue;
        }

        inParagraph = true;
        paragraphLines.push(line);
      }

      if (paragraphLines.length > 0) {
        const cleaned = stripProjectIdFragments(paragraphLines.join(" ").trim());
        return cleaned || undefined;
      }

      // Fallback: first non-heading, non-metadata line in the full document.
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;
        if (isHeadingLine(rawLine)) continue;
        if (isMetadataLine(line)) continue;
        const cleaned = stripProjectIdFragments(normalizeLineText(line));
        if (cleaned) return cleaned;
      }

      return undefined;
    },
    [],
  );

  const handleFileUploadClick = () => {
    if (isChatMessageSendBlocked) return;
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isChatMessageSendBlocked) return;
    const files = Array.from(e.target.files || []);
    const validation = validateFiles([], files);
    if (!validation.valid) {
      console.error("File upload validation failed", validation.errors);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }
    setSelectedFiles((prev) => [...prev, ...files]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveFile = (index: number) => {
    if (isChatMessageSendBlocked) return;
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const isAskModeSelected = selectedAgent === "Ask";
  const _isAskOriginSession = initialAgent?.trim() === "Ask";
  const shouldShowProjectContextAction =
    hasProjectCreated && isAskModeSelected;

  const handleToggleChatHistoryContext = useCallback(
    async (assistantMsg: ChatMessage) => {
      if (!chatSessionId || !projectId) {
        return;
      }

      if (!assistantMsg.id || chatContextUpdatingMessageId) {
        return;
      }

      setChatContextUpdatingMessageId(assistantMsg.id);
      try {
        // If this message is already the boundary → toggle it off (DELETE).
        if (chatContextBoundaryUiMessageId === assistantMsg.id) {
          await removeChatHistoryProjectContext(projectId, chatSessionId);
          setChatContextBoundaryMessageId(null);
          setChatContextBoundaryUiMessageId(null);
          // Clear the cached UI ID so the button resets on navigation too.
          if (chatSessionId) {
            delete boundaryUiIdCacheRef.current[chatSessionId];
          }
          window.dispatchEvent(new CustomEvent("project-saved", { detail: { projectId } }));
          if (contextActionToastTimeoutRef.current) clearTimeout(contextActionToastTimeoutRef.current);
          setContextActionToast({ messageId: assistantMsg.id, type: "removed" });
          contextActionToastTimeoutRef.current = setTimeout(() => setContextActionToast(null), 1500);
          return;
        }

        const boundaryMessageId = await resolvePersistedBoundaryMessageId(
          assistantMsg,
        );
        if (!boundaryMessageId) {
          setCopyToast({
            title: "Message syncing",
            message:
              "This response is still syncing. Please try again in a moment.",
            variant: "info",
          });
          return;
        }

        let markdownFile: File | undefined;
        let contextTitle: string | undefined;
        let contextDescription: string | undefined;

        // Prefer persisted history (chat_id scoped) so the attachment survives reloads.
        const historyCanvas = await getLatestAskCanvasMarkdownFromHistory();
        const fallbackCanvasMsg = [...messages]
          .reverse()
          .find(
            (m) =>
              m.role === "assistant" &&
              m.canvasData?.kind === "ask" &&
              m.canvasData.markdown,
          );

        const markdownSource =
          historyCanvas?.markdown ?? fallbackCanvasMsg?.canvasData?.markdown;

        if (markdownSource) {
          const md = markdownSource;
          contextTitle =
            historyCanvas?.title ||
            fallbackCanvasMsg?.canvasData?.title ||
            "Canvas Document";
          contextDescription = extractContextDescriptionFromMarkdown(md);
          const fileName = `${contextTitle.replace(/[^a-z0-9_\- ]/gi, "_")}.md`;
          markdownFile = new File([md], fileName, { type: "text/markdown" });
        }

        const response = await addChatHistoryProjectContext(
          projectId,
          chatSessionId,
          boundaryMessageId,
          {
            contextTitle: contextTitle ?? "Ask Mode Chat History",
            contextDescription,
            markdownFile,
          },
        );
        setChatContextBoundaryMessageId(response.boundary_message_id);
        setChatContextBoundaryUiMessageId(assistantMsg.id);
        // Cache the UI message ID so the button state survives navigation back
        // to this session (where messages may still have temp frontend IDs).
        if (chatSessionId) {
          boundaryUiIdCacheRef.current[chatSessionId] = assistantMsg.id;
        }
        // Notify the Project Details panel to re-fetch so the new context appears.
        window.dispatchEvent(
          new CustomEvent("project-saved", { detail: { projectId } }),
        );
        if (contextActionToastTimeoutRef.current) clearTimeout(contextActionToastTimeoutRef.current);
        setContextActionToast({ messageId: assistantMsg.id, type: "added" });
        contextActionToastTimeoutRef.current = setTimeout(() => setContextActionToast(null), 1500);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Failed to update chat history context.";
        setCopyToast({
          title: "Context update failed",
          message,
          variant: "error",
        });
      } finally {
        setChatContextUpdatingMessageId(null);
      }
    },
    [
      addChatHistoryProjectContext,
      chatContextBoundaryUiMessageId,
      chatContextUpdatingMessageId,
      chatSessionId,
      contextActionToast,
      messages,
      extractContextDescriptionFromMarkdown,
      getLatestAskCanvasMarkdownFromHistory,
      resolvePersistedBoundaryMessageId,
      projectId,
      removeChatHistoryProjectContext,
    ],
  );

  const uploadFiles = useCallback(
    async (
      files: File[],
      message?: string,
      options?: {
        guardrailsConfirmed?: boolean;
        confidentialConfirmed?: boolean;
        resetContext?: boolean;
      },
    ) => {
      if (files.length === 0) return;
      if (!chatSessionId || !processSSEMessage) {
        throw new Error(
          "Upload unavailable: missing chat session or SSE handler",
        );
      }
      const formData = new FormData();
      // Backend expects repeated "files" multipart parts; one per file.
      for (const file of files) {
        formData.append("files", file);
      }
      const params = new URLSearchParams();
      params.set("chat_id", chatSessionId);
      if (projectId) params.set("project_id", projectId);
      if (isAskModeSelected) params.set("ask_mode", "true");
      if (message) params.set("message", message);
      if (options?.guardrailsConfirmed) {
        params.set("guardrails_confirmed", "true");
      }
      if (options?.confidentialConfirmed) {
        params.set("confidential_confirmed", "true");
      }
      if (options?.resetContext) {
        params.set("reset_context", "true");
      }
      params.set("model", selectedModel);
      const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
      const res = await authFetch(url, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        try {
          const errorData = (await res.json()) as Record<string, unknown>;
          const detail =
            errorData &&
            typeof errorData.detail === "object" &&
            errorData.detail !== null
              ? (errorData.detail as Record<string, unknown>)
              : errorData;
          const code =
            typeof detail.code === "string" ? detail.code : "";

          if (code === "policy_reject") {
            const category = (detail.category as string) || "Unknown Policy";
            const filename = (detail.filename as string) || "uploaded file";
            const rule = ((detail.rule as string) || "").trim();
            const reason = ((detail.reason as string) || "").trim();
            const baseText =
              "Your request was blocked by Canvas safety policy. Please rephrase or contact your administrator.";
            let composed = `**File upload blocked** (${filename}):\n\n${baseText}\n\n**Blocked Category:** ${category}`;
            if (rule) composed += `\n\n**Failed Rule:** ${rule}`;
            if (reason) composed += `\n\n**Reason:** ${reason}`;
            throw new Error(composed);
          }
          if (
            code === "context_switch_confirmation_required" ||
            code === "confidential_confirmation_required" ||
            res.status === 409
          ) {
            const confirmationCode =
              code === "confidential_confirmation_required"
                ? "confidential_confirmation_required"
                : "context_switch_confirmation_required";
            const incomingActions = Array.isArray(detail.actions)
              ? (detail.actions as unknown[]).filter(
                  (a): a is string => typeof a === "string",
                )
              : undefined;
            const err = new Error("Confirmation required");
            (
              err as Error & {
                contextSwitchConfirmation?: {
                  warningMessage: string;
                  originalMessage: string;
                  reason: string;
                  confirmationCode:
                    | "context_switch_confirmation_required"
                    | "confidential_confirmation_required";
                  actions?: string[];
                  rule?: string;
                };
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
              actions: incomingActions,
              rule: typeof detail.rule === "string" ? detail.rule : undefined,
            };
            throw err;
          }
        } catch (parseError) {
          if (
            parseError instanceof Error &&
            (parseError.message.startsWith("File upload blocked") ||
              parseError.message.startsWith("**File upload blocked") ||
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
            const data = JSON.parse(
              jsonStr,
            ) as import("../hooks/useSSE").SSEMessage;
            processSSEMessage(data);
          } catch {
            // skip parse errors
          }
        }
      }
    },
    [
      projectId,
      chatSessionId,
      processSSEMessage,
      isAskModeSelected,
      selectedModel,
    ],
  );

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [inputText]);

  // Listen for step-agent-assigned-stream events and render a hard-coded assistant message (no API)
  useEffect(() => {
    // Maintain a small local queue of custom event messages that render as left-side bubbles
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          stepName?: string;
          agentName?: string;
          message?: string;
          chatSessionId?: string;
        }>
      ).detail;
      const targetChatSessionId = detail?.chatSessionId ?? chatSessionId;
      if (!targetChatSessionId) return;

      const stepName = detail?.stepName?.trim();
      const agentName = detail?.agentName?.trim();
      const rawMessage = detail?.message?.trim();
      const content =
        rawMessage ||
        (agentName && stepName
          ? `Agent ${agentName} has been mapped to ${stepName}`
          : "");
      if (!content) return;

      // Add a local left-side bubble for this event (keeps it visually distinct from normal chat messages)
      setCustomEventMessagesByChat((prev) => {
        const existing = prev[targetChatSessionId] ?? [];
        return {
          ...prev,
          [targetChatSessionId]: [
            ...existing,
            { id: `evt-${Date.now()}`, content, timestamp: Date.now() },
          ],
        };
      });

      // NOTE: We no longer append to session via onAddUserMessageOnly or onAddAssistantMessageOnly
      // so it *only* displays as the custom left-side gray bubble instead of appearing again as a normal chat message.
    };

    window.addEventListener("step-agent-assigned-stream", handler);
    return () =>
      window.removeEventListener("step-agent-assigned-stream", handler);
  }, [onAddUserMessageOnly, chatSessionId]);

  const canSend =
    !isCollabChat && (inputText.trim().length > 0 || selectedFiles.length > 0);
  const streamOptions = { askMode: isAskModeSelected };
  const headerTitle = showVersionHistory ? "Version History" : "Chat";

  const latestContextSwitchWarning = useMemo(
    () =>
      [...contextSwitchWarnings]
        .reverse()
        .find((warning) => !warning.confirmed && !warning.declined) ?? null,
    [contextSwitchWarnings],
  );

  const markContextSwitchWarningResolved = useCallback(
    (
      warningId: string,
      resolution: Pick<ContextSwitchWarning, "confirmed" | "declined">,
    ) => {
      setContextSwitchWarnings((prev) =>
        prev.map((warning) =>
          warning.id === warningId ? { ...warning, ...resolution } : warning,
        ),
      );
    },
    [],
  );

  const getPendingContextSwitchSendOptions = useCallback(() => {
    if (
      latestContextSwitchWarning?.confirmationCode !==
      "context_switch_confirmation_required"
    ) {
      return null;
    }

    return {
      guardrailsConfirmed: true,
      resetContext: true,
      warningId: latestContextSwitchWarning.id,
    };
  }, [latestContextSwitchWarning]);

  const startFileUploadFlow = useCallback(async () => {
    if (isChatMessageSendBlocked) return;
    if (!chatSessionId || !onAddFileUploadMessages || !onStartUploadStream)
      return;
    const filesToUpload = [...selectedFiles];
    const pendingContextSwitchOptions = getPendingContextSwitchSendOptions();
    onAddFileUploadMessages(filesToUpload);
    setSelectedFiles([]);
    resetInputText();
    setChatInputDraft(chatSessionId, "");
    onStartUploadStream({ askMode: isAskModeSelected, model: selectedModel });
    try {
      await uploadFiles(
        filesToUpload,
        undefined,
        pendingContextSwitchOptions ?? undefined,
      );
      if (pendingContextSwitchOptions?.warningId) {
        markContextSwitchWarningResolved(pendingContextSwitchOptions.warningId, {
          confirmed: true,
          declined: false,
        });
      }
    } catch (error) {
      console.error("File upload failed", error);
      const maybeContext = (
        error as Error & {
          contextSwitchConfirmation?: {
            warningMessage: string;
            originalMessage: string;
            reason: string;
            confirmationCode?:
              | "context_switch_confirmation_required"
              | "confidential_confirmation_required";
            actions?: string[];
            rule?: string;
          };
        }
      ).contextSwitchConfirmation;
      if (maybeContext) {
        onDiscardUploadStream?.();
        setContextSwitchWarnings((prev) => [
          ...prev,
          {
            id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            ...maybeContext,
            files: filesToUpload,
            createdAt: Date.now(),
          },
        ]);
        return;
      }
      const errorMessage =
        error instanceof Error ? error.message : "File upload failed.";
      onFailUploadStream?.(errorMessage);
    } finally {
      clearUploadStreaming?.();
    }
  }, [
    isChatMessageSendBlocked,
    chatSessionId,
    selectedFiles,
    onAddFileUploadMessages,
    onStartUploadStream,
    getPendingContextSwitchSendOptions,
    markContextSwitchWarningResolved,
    uploadFiles,
    clearUploadStreaming,
    onDiscardUploadStream,
    onFailUploadStream,
    resetInputText,
    setChatInputDraft,
    isAskModeSelected,
    selectedModel,
  ]);

  const handleProceedContextSwitch = useCallback(async (captured?: ContextSwitchWarning) => {
    if (isChatMessageSendBlocked) {
      return;
    }
    const effectiveWarning = latestContextSwitchWarning ?? captured;
    if (!effectiveWarning) {
      return;
    }
    markContextSwitchWarningResolved(effectiveWarning.id, {
      confirmed: true,
      declined: false,
    });
    const selectionTs = Math.max(Date.now(), effectiveWarning.createdAt + 1);
    setContextSelectionHistory((prev) => [
      ...prev,
      {
        id: `sel-${Date.now()}`,
        label: "Selected: Yes, proceed",
        timestamp: selectionTs,
      },
    ]);

    if (effectiveWarning.files && effectiveWarning.files.length > 0) {
      const isConfidentialConfirmation =
        effectiveWarning.confirmationCode === "confidential_confirmation_required";
      if (onStartUploadStream) {
        onStartUploadStream({
          askMode: isAskModeSelected,
          model: selectedModel,
        });
      }
      try {
        await uploadFiles(
          effectiveWarning.files,
          effectiveWarning.originalMessage || undefined,
          {
            guardrailsConfirmed: !isConfidentialConfirmation,
            confidentialConfirmed: isConfidentialConfirmation,
            resetContext: !isConfidentialConfirmation,
          },
        );
      } catch (error) {
        console.error("File upload retry failed", error);
        // A second 409 can land here when confirming confidentiality on
        // an off-topic doc — the backend clears the confidential rule
        // and then surfaces the doc_context_switch warning. Re-extract
        // ``contextSwitchConfirmation`` and push the new warning so the
        // user sees Snap back / Create new project buttons.
        const chained = (
          error as Error & {
            contextSwitchConfirmation?: {
              warningMessage: string;
              originalMessage: string;
              reason: string;
              confirmationCode?:
                | "context_switch_confirmation_required"
                | "confidential_confirmation_required";
              actions?: string[];
              rule?: string;
            };
          }
        ).contextSwitchConfirmation;
        if (chained) {
          setContextSwitchWarnings((prev) => [
            ...prev,
            {
              id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              ...chained,
              files: effectiveWarning.files,
              createdAt: Date.now(),
            },
          ]);
        } else {
          const errorMessage =
            error instanceof Error ? error.message : "File upload failed.";
          onFailUploadStream?.(errorMessage);
        }
      } finally {
        clearUploadStreaming?.();
      }
    } else {
      const content = effectiveWarning.originalMessage.trim();
      if (!content) {
        return;
      }
      // Use startTextStreamOnly so we don't add a duplicate user bubble —
      // the original message is already in the chat from the initial send.
      if (startTextStreamOnly) {
        startTextStreamOnly(content, undefined, {
          askMode: isAskModeSelected,
          guardrailsConfirmed: true,
          resetContext: true,
        });
      } else if (onSendMessage) {
        await onSendMessage(content, selectedModel, {
          askMode: isAskModeSelected,
          guardrailsConfirmed: true,
          resetContext: true,
        });
      }
    }
    resetInputText();
    if (chatSessionId) {
      setChatInputDraft(chatSessionId, "");
    }
  }, [
    onSendMessage,
    startTextStreamOnly,
    isChatMessageSendBlocked,
    latestContextSwitchWarning,
    markContextSwitchWarningResolved,
    onStartUploadStream,
    uploadFiles,
    onDiscardUploadStream,
    onFailUploadStream,
    clearUploadStreaming,
    selectedModel,
    isAskModeSelected,
    resetInputText,
    chatSessionId,
    setChatInputDraft,
  ]);

  const handleDeclineContextSwitch = useCallback((captured?: ContextSwitchWarning) => {
    const activeWarning = latestContextSwitchWarning;
    const effectiveWarning = activeWarning ?? captured;
    if (effectiveWarning) {
      markContextSwitchWarningResolved(effectiveWarning.id, {
        confirmed: false,
        declined: true,
      });
    }
    const selectionTs = effectiveWarning
      ? Math.max(Date.now(), effectiveWarning.createdAt + 1)
      : Date.now();
    setContextSelectionHistory((prev) => [
      ...prev,
      {
        id: `sel-${Date.now()}`,
        label: "Selected: No, stay here",
        timestamp: selectionTs,
      },
    ]);
    clearUploadStreaming?.();
  }, [clearUploadStreaming, latestContextSwitchWarning, markContextSwitchWarningResolved]);

  /**
   * Phase 3 — Snap-back action. User chose to discard the pivoting message
   * and stay within the project context. We POST to the backend snap-back
   * endpoint which writes a `role=system` row into ``conversation_history``
   * as a visible audit trail, then dismiss the card locally.
   */
  const handleSnapBackContextSwitch = useCallback(
    async (captured?: ContextSwitchWarning) => {
      const effectiveWarning = latestContextSwitchWarning ?? captured;
      if (!effectiveWarning) return;

      markContextSwitchWarningResolved(effectiveWarning.id, {
        confirmed: false,
        declined: true,
      });

      const selectionTs = Math.max(Date.now(), effectiveWarning.createdAt + 1);
      setContextSelectionHistory((prev) => [
        ...prev,
        {
          id: `sel-${Date.now()}`,
          label: "Selected: Snap back",
          timestamp: selectionTs,
        },
      ]);
      clearUploadStreaming?.();

      if (!chatSessionId) return;
      try {
        await authFetch(
          `${API_BASE_URL}/v1/chat-sessions/${chatSessionId}/snap-back`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              discarded_message: effectiveWarning.originalMessage,
              rule: effectiveWarning.rule,
              reason: effectiveWarning.reason,
            }),
          },
        );
      } catch (err) {
        console.error("snap-back call failed", err);
      }
    },
    [
      chatSessionId,
      clearUploadStreaming,
      latestContextSwitchWarning,
      markContextSwitchWarningResolved,
    ],
  );

  /**
   * Phase 4 — Open-new-chat action. Creates a fresh chat session (no
   * project — the new topic gets a clean slate, free of the previous
   * project's context), pre-fills the input draft with the discarded
   * message, then navigates to the new session. The user can refine the
   * message and send it themselves; we deliberately do NOT auto-send so
   * guardrails get a clean run against the new (empty) context.
   */
  const handleOpenNewChatFromContextSwitch = useCallback(
    async (captured?: ContextSwitchWarning) => {
      const effectiveWarning = latestContextSwitchWarning ?? captured;
      if (!effectiveWarning) return;

      markContextSwitchWarningResolved(effectiveWarning.id, {
        confirmed: false,
        declined: true,
      });

      const selectionTs = Math.max(Date.now(), effectiveWarning.createdAt + 1);
      setContextSelectionHistory((prev) => [
        ...prev,
        {
          id: `sel-${Date.now()}`,
          label: "Selected: Create new project",
          timestamp: selectionTs,
        },
      ]);
      clearUploadStreaming?.();

      const seedMessage = effectiveWarning.originalMessage.trim();
      try {
        // Create a NEW PROJECT whose context is derived from the user's
        // pivoting message — that's the topic they actually want to work
        // on. ``POST /v1/projects`` does NOT auto-create a chat session
        // when called without ``chat_session_id``, so the response's
        // ``chat_sessions`` array comes back empty. We therefore chain a
        // dedicated ``POST /v1/chat-sessions`` call (project-linked) to
        // get the chat id to navigate to.
        // Ask the backend to derive a short, 2-3 word title via LLM.
        // Pass any rejected filenames so the LLM has real subject signal
        // (e.g. "REQUEST FOR PROPOSAL AIG- public.docx" → "AIG RFP
        // Analysis" instead of a generic "Document Analysis"). Falls
        // back to a local heuristic on failure.
        const carryFilenames = (effectiveWarning.files ?? [])
          .map((f) => f?.name)
          .filter((n): n is string => typeof n === "string" && n.length > 0);
        const derivedProjectName = await _suggestProjectName(
          seedMessage,
          carryFilenames,
        );
        const created = await createProject({
          project_name: derivedProjectName,
          project_type: "Custom",
          project_description: seedMessage || derivedProjectName,
        });

        let newChatId = created.chat_sessions?.[0]?.chat_id;
        if (!newChatId && created.project_id) {
          const session = await createChatSession({
            project_id: created.project_id,
          });
          newChatId = session.chat_id;
        }
        if (!newChatId) {
          throw new Error(
            "Could not obtain a chat session for the new project",
          );
        }

        // Hand the seed message (and any rejected files from the
        // doc_context_switch warning) off via navigation state so
        // ``useSession`` auto-sends them through the normal chat flow.
        // The original upload was aborted by the 409, so the doc never
        // landed in storage — carrying ``initialFiles`` re-uploads them
        // against the new project's chat session, and backend's
        // first-message gate injects the new project's context for an
        // IH canvas/markdown response.
        const carryFiles = effectiveWarning.files ?? [];
        navigate(ROUTE_PATHS.PLAYGROUND, {
          state: {
            sessionId: newChatId,
            projectId: created.project_id,
            project_id: created.project_id,
            chatInitiator: "context-switch-new-chat",
            askMode: isAskModeSelected,
            ...(seedMessage ? { initialMessage: seedMessage } : {}),
            ...(carryFiles.length > 0 ? { initialFiles: carryFiles } : {}),
          },
        });
      } catch (err) {
        console.error(
          "Failed to create new project from context-switch confirmation",
          err,
        );
      }
    },
    [
      clearUploadStreaming,
      createChatSession,
      createProject,
      isAskModeSelected,
      latestContextSwitchWarning,
      markContextSwitchWarningResolved,
      navigate,
    ],
  );

  const handleSend = async () => {
    if (isChatMessageSendBlocked || !canSend || isLoading || isActivelyStreaming)
      return;

    const resolvedInput = resolveInputForSend(inputText).trim();

    // Ask mode + files: upload first (with SSE), then stream after upload completes
    if (selectedAgent === "Ask" && selectedFiles.length > 0) {
      if (onAddFileUploadMessages && onStartUploadStream) {
        const filesToUpload = [...selectedFiles];
        const content = resolvedInput;
        const pendingContextSwitchOptions = getPendingContextSwitchSendOptions();
        onAddFileUploadMessages(filesToUpload, content || undefined, false);
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) setChatInputDraft(chatSessionId, "");
        onStartUploadStream({ askMode: isAskModeSelected, model: selectedModel });
        try {
          await uploadFiles(filesToUpload, content || undefined, pendingContextSwitchOptions ?? undefined);
          if (pendingContextSwitchOptions?.warningId) {
            markContextSwitchWarningResolved(pendingContextSwitchOptions.warningId, {
              confirmed: true,
              declined: false,
            });
          }
        } catch (error) {
          console.error("File upload failed", error);
          const maybeContext = (
            error as Error & {
              contextSwitchConfirmation?: {
                warningMessage: string;
                originalMessage: string;
                reason: string;
                confirmationCode?:
                  | "context_switch_confirmation_required"
                  | "confidential_confirmation_required";
                actions?: string[];
                rule?: string;
              };
            }
          ).contextSwitchConfirmation;
          if (maybeContext) {
            onDiscardUploadStream?.();
            setContextSwitchWarnings((prev) => [
              ...prev,
              {
                id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                ...maybeContext,
                files: filesToUpload,
                createdAt: Date.now(),
              },
            ]);
            return;
          }
          const errorMessage = error instanceof Error ? error.message : "File upload failed.";
          onFailUploadStream?.(errorMessage);
          return;
        }
        // Only stream text separately when no message was sent with the upload.
        // If content was sent with the file, the upload stream already handled it.
        if (!content) {
          startTextStreamOnly?.(content, undefined, streamOptions);
        }
      }
      return;
    }

    // Combined text + file flow — ONE user message, stream first THEN upload (sequential to avoid shared streamingMessageIdRef conflict)
    if (selectedFiles.length > 0 && inputText.trim().length > 0) {
      if (onAddFileUploadMessages && onStartUploadStream) {
        const filesToUpload = [...selectedFiles];
        const content = resolvedInput;
        const pendingContextSwitchOptions = getPendingContextSwitchSendOptions();

        onAddFileUploadMessages(filesToUpload, content, false);
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) {
          setChatInputDraft(chatSessionId, "");
        }
        onStartUploadStream({ askMode: isAskModeSelected, model: selectedModel });
        (async () => {
          try {
            await uploadFiles(filesToUpload, content, pendingContextSwitchOptions ?? undefined);
            if (pendingContextSwitchOptions?.warningId) {
              markContextSwitchWarningResolved(pendingContextSwitchOptions.warningId, {
                confirmed: true,
                declined: false,
              });
            }
          } catch (error) {
            console.error("File upload failed", error);
            const maybeContext = (
              error as Error & {
                contextSwitchConfirmation?: {
                  warningMessage: string;
                  originalMessage: string;
                  reason: string;
                  confirmationCode?:
                    | "context_switch_confirmation_required"
                    | "confidential_confirmation_required";
                  actions?: string[];
                  rule?: string;
                };
              }
            ).contextSwitchConfirmation;
            if (maybeContext) {
              onDiscardUploadStream?.();
              setContextSwitchWarnings((prev) => [
                ...prev,
                {
                  id: `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                  ...maybeContext,
                  files: filesToUpload,
                  createdAt: Date.now(),
                },
              ]);
              return;
            }
            const errorMessage = error instanceof Error ? error.message : "File upload failed.";
            onFailUploadStream?.(errorMessage);
          } finally {
            clearUploadStreaming?.();
          }
        })();
      }
      return;
    }

    // File-only flow
    if (selectedFiles.length > 0) {
      await startFileUploadFlow();
      return;
    }

    if (inputText.trim().length > 0 && onSendMessage) {
      const pendingContextSwitchOptions = getPendingContextSwitchSendOptions();
      const trimmed = inputText.trim().toLowerCase();

      // Tool lock: block typed trigger for GeneratePPT when lock is active
      if (activeToolLock?.toolName === "generate_ppt") {
        const blockedPhrases = [
          "yes",
          "generate ppt",
          "generate presentation",
          "create ppt",
          "download as pdf",
        ];
        const isToolIntent = blockedPhrases.some(
          (p) => trimmed === p || trimmed.includes(p),
        );
        if (isToolIntent) {
          setToolLockToast({
            title: "Use the action button",
            message: "Please click 'Yes, Generate PPT' to continue.",
          });
          return;
        }
      }

      // Restrict ```xml pattern in chat box (always blocked)
      const tripleBacktickXmlRegex = /```\s*xml/i;
      if (tripleBacktickXmlRegex.test(inputText)) {
        setToolLockToast({
          title: "Pattern not allowed",
          message: "The ```xml pattern is not allowed in chat messages.",
        });
        return;
      }

      // Restrict '''xml pattern in chat box, but allow if it contains <metadata>
      // This exception is intentional: '''xml blocks with <metadata> are used for form submissions
      const tripleQuoteXmlRegex = /'''\s*xml/i;
      if (tripleQuoteXmlRegex.test(inputText)) {
        // Check if the content between '''xml and closing ''' contains <metadata>
        const tripleQuoteMatch = inputText.match(/'''\s*xml([\s\S]*?)'''/i);
        const hasMetadata =
          tripleQuoteMatch && /<metadata>/i.test(tripleQuoteMatch[1]);

        if (!hasMetadata) {
          setToolLockToast({
            title: "Pattern not allowed",
            message:
              "The '''xml pattern is not allowed in chat messages unless it contains <metadata>.",
          });
          return;
        }
      }

      await onSendMessage(
        resolvedInput,
        selectedModel,
        pendingContextSwitchOptions
          ? {
              ...streamOptions,
              guardrailsConfirmed: true,
              resetContext: true,
            }
          : streamOptions,
      );
      if (pendingContextSwitchOptions?.warningId) {
        markContextSwitchWarningResolved(pendingContextSwitchOptions.warningId, {
          confirmed: true,
          declined: false,
        });
      }
      resetInputText();
      if (chatSessionId) {
        setChatInputDraft(chatSessionId, "");
      }
      return;
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isChatMessageSendBlocked) {
      e.preventDefault();
      return;
    }
    // Typing lock: block all keyboard input when GeneratePPT tool lock is active
    if (activeToolLock?.toolName === "generate_ppt") {
      e.preventDefault();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
  const isToolLockActive = activeToolLock?.toolName === "generate_ppt";
  const areChatControlsDisabled =
    isLoading || isActivelyStreaming || isToolLockActive || isCollabChat;
  const isTextAreaDisabled = isLoading || isToolLockActive || isCollabChat;

  /** True when message is only ProjectInit HIDDEN metadata (save-project response with no visible text). Hide reactions in that case. */
  const isProjectInitOnlyMessage = (message: ChatMessage): boolean => {
    if (message.role !== "assistant") return false;
    const hasVisibleText =
      (message.content ?? "").trim().length > 0 ||
      (message.parts?.some(
        (p) =>
          p.type === "text" &&
          typeof p.value === "string" &&
          p.value.trim().length > 0,
      ) ??
        false);
    if (hasVisibleText) return false;
    const metadataParts =
      message.parts?.filter(
        (p): p is typeof p & { type: "metadata" } => p.type === "metadata",
      ) ?? [];
    if (metadataParts.length === 0) return false;
    for (const p of metadataParts) {
      const meta = p.value as {
        fields?: Array<{ id?: string; name?: string; type?: string }>;
      };
      const fields = meta?.fields;
      if (!Array.isArray(fields) || fields.length !== 1) return false;
      const f = fields[0];
      const isHidden = f.type === "hidden" || f.type === "HIDDEN";
      const isProjectInit = f.id === "ProjectInit" || f.name === "ProjectInit";
      if (!isHidden || !isProjectInit) return false;
    }
    return true;
  };

  // Helper function to determine if reactions should be shown
  const shouldShowReactions = (message: ChatMessage): boolean => {
    if (message.role !== "assistant") {
      return false;
    }

    // Only show reactions when there is visible assistant output.
    // This prevents icon rows from appearing next to user prompts for
    // empty/finalized assistant placeholder messages.
    const hasVisibleContent =
      !!(message.content && message.content.trim().length > 0) ||
      !!(message.parts && message.parts.length > 0) ||
      !!message.canvasData;
    if (!hasVisibleContent) {
      return false;
    }

    // No reaction bar for project-init-only messages (save project: no visible content, opens step config)
    if (isProjectInitOnlyMessage(message)) {
      return false;
    }

    // Must not be streaming
    if (message.isStreaming) {
      return false;
    }

    // Must be final (streaming finished)
    if (!message.isFinal) {
      return false;
    }

    // If message has metadata, it must be submitted
    // If no metadata, reactions can show
    if (message.hasMetadata) {
      return message.metadataSubmitted === true;
    }

    // No metadata - reactions can show
    return true;
  };

  /**
   * When an MCP_UI form follows an assistant text bubble, reactions belong below the form
   * (content → MCP-UI → copy/like/dislike), not between text and form.
   */
  const { assistantIdsDeferMcpReactions, trailingReactionsAfterMcpId } =
    useMemo(() => {
      const defer = new Set<string>();
      const trailing = new Map<string, ChatMessage>();
      for (let i = 0; i < messages.length; i++) {
        const cur = messages[i];
        if (cur.role !== "assistant" || cur.type === "MCP_UI") continue;
        if (messages[i + 1]?.type !== "MCP_UI") continue;
        defer.add(cur.id);
        let lastMcp = i + 1;
        while (
          lastMcp + 1 < messages.length &&
          messages[lastMcp + 1].type === "MCP_UI"
        ) {
          lastMcp += 1;
        }
        trailing.set(messages[lastMcp].id, cur);
      }
      return {
        assistantIdsDeferMcpReactions: defer,
        trailingReactionsAfterMcpId: trailing,
      };
    }, [messages]);

  const handleCopyAssistantMessage = useCallback(
    async (assistantMsg: ChatMessage) => {
      const text = getAssistantMessageCopyText(assistantMsg);
      if (!text) {
        setCopyToast({
          title: "Nothing to copy",
          message: "This message has no text content to copy.",
          variant: "info",
        });
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        setCopyToast({
          title: "Copied",
          message: "Assistant message copied to clipboard.",
          variant: "success",
        });
        if (copySuccessTimeoutRef.current) {
          clearTimeout(copySuccessTimeoutRef.current);
        }
        setCopiedMessageId(assistantMsg.id);
        copySuccessTimeoutRef.current = setTimeout(() => {
          setCopiedMessageId(null);
          copySuccessTimeoutRef.current = null;
        }, 3000);
      } catch {
        setCopyToast({
          title: "Copy failed",
          message:
            "Could not access the clipboard. Check your browser permissions.",
          variant: "error",
        });
      }
    },
    [],
  );

  const handleThumbVote = useCallback(
    (messageId: string, vote: "up" | "down") => {
      if (isChatMessageSendBlocked) return;
      setThumbVoteByMessageId((prev) => {
        if (prev[messageId] === vote) {
          const next = { ...prev };
          delete next[messageId];
          return next;
        }
        return { ...prev, [messageId]: vote };
      });
    },
    [isReadOnly],
  );

  const renderAssistantReactionBar = (assistantMsg: ChatMessage) => {
    const showCopied = copiedMessageId === assistantMsg.id;
    const thumbVote = thumbVoteByMessageId[assistantMsg.id];
    const isBoundarySelected = chatContextBoundaryUiMessageId === assistantMsg.id;
    const isContextUpdating = chatContextUpdatingMessageId === assistantMsg.id;
    const isContextJustAdded = contextActionToast?.messageId === assistantMsg.id && contextActionToast.type === "added";
    const isContextJustRemoved = contextActionToast?.messageId === assistantMsg.id && contextActionToast.type === "removed";

    // Icon: loader while API in flight → correct.svg briefly after add → folder-check.svg when selected → StartNewChat.svg by default
    const contextIconSrc = isContextUpdating
      ? loaderIcon
      : isContextJustAdded
        ? correctIcon
        : isBoundarySelected
          ? folderCheckIcon
          : startNewChatIcon;

    const contextTooltip = isContextUpdating
      ? "Updating project context..."
      : isBoundarySelected
        ? "Remove from project context"
        : "Add chat history to project context";
    const durationSeconds = assistantMsg.timeTakenSeconds;
    const showDuration =
      typeof durationSeconds === "number" && durationSeconds > 0;
    return (
      <>
      <div className="reactionBar" data-reaction-message-id={assistantMsg.id}>
        <span
          className={`reactionTime${showDuration ? "" : " reactionTime--icon-only"}`}
          aria-label={
            showDuration ? `Response time ${durationSeconds}s` : "Response time"
          }
        >
          <img src={timeIcon} alt="" width="16" height="16" aria-hidden />
          {showDuration && (
            <span className="reactionTime__text">{durationSeconds}s</span>
          )}
        </span>
        <AppTooltip content={showCopied ? "Copied" : "Copy message"}>
          <button
            type="button"
            className={`reactionBtn${showCopied ? " reactionBtn--copied" : ""}`}
            aria-label={showCopied ? "Copied" : "Copy message"}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void handleCopyAssistantMessage(assistantMsg);
            }}
          >
            {showCopied ? (
              <BsCheck
                className="reactionBtn__copiedIcon"
                aria-hidden
                size={18}
              />
            ) : (
              <img src={copyIcon} alt="" width="16" height="16" />
            )}
          </button>
        </AppTooltip>
        <AppTooltip
          content={thumbVote === "up" ? "Remove thumbs up" : "Thumbs up"}
        >
          <button
            type="button"
            className={`reactionBtn${thumbVote === "up" ? " reactionBtn--thumb-selected" : ""}`}
            aria-label={thumbVote === "up" ? "Remove thumbs up" : "Thumbs up"}
            aria-pressed={thumbVote === "up"}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleThumbVote(assistantMsg.id, "up");
            }}
          >
            <img
              src={thumbVote === "up" ? thumbsUpFilledIcon : thumbsUpIcon}
              className="reactionBtn__thumbIcon"
              width={16}
              height={16}
              aria-hidden
            />
          </button>
        </AppTooltip>
        <AppTooltip
          content={thumbVote === "down" ? "Remove thumbs down" : "Thumbs down"}
        >
          <button
            type="button"
            className={`reactionBtn${thumbVote === "down" ? " reactionBtn--thumb-selected" : ""}`}
            aria-label={
              thumbVote === "down" ? "Remove thumbs down" : "Thumbs down"
            }
            aria-pressed={thumbVote === "down"}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleThumbVote(assistantMsg.id, "down");
            }}
          >
            <img
              src={thumbVote === "down" ? thumbsDownFilledIcon : thumbsDownIcon}
              className="reactionBtn__thumbIcon"
              width={16}
              height={16}
              aria-hidden
            />
          </button>
        </AppTooltip>
        {shouldShowProjectContextAction && (
          <AppTooltip content={contextTooltip}>
            <button
              type="button"
              className={`reactionBtn${isBoundarySelected ? " reactionBtn--context-selected" : ""}`}
              aria-label={
                isBoundarySelected
                  ? "Remove chat history from project context"
                  : "Add chat history to project context"
              }
              aria-pressed={isBoundarySelected}
              disabled={isContextUpdating}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleToggleChatHistoryContext(assistantMsg);
              }}
            >
              <img
                src={contextIconSrc}
                alt=""
                width={16}
                height={16}
                className={isContextUpdating ? "spin" : undefined}
                aria-hidden
              />
            </button>
          </AppTooltip>
        )}
      </div>
      {(isContextJustAdded || isContextJustRemoved) && (
        <div className="reactionBar__contextToast">
          {isContextJustAdded ? "✓ Added to project source" : "Removed from project source"}
        </div>
      )}
      </>
    );
  };

  const showReactionsOnAssistantBubble = (assistantMsg: ChatMessage) =>
    shouldShowReactions(assistantMsg) &&
    !assistantIdsDeferMcpReactions.has(assistantMsg.id);

  // Render the canvas reference button that appears below a message when it triggered a canvas update
  const renderCanvasButton = (message: ChatMessage) => {
    const cd = message.canvasData;
    if (!cd || message.isStreaming || cd.kind === "journey") return null;

    const handleDownload = (e: React.MouseEvent) => {
      e.stopPropagation();
      const md = cd.markdown ?? "";
      const blob = new Blob([md], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${cd.title.replace(/[^a-z0-9_\- ]/gi, "_")}.md`;
      a.click();
      URL.revokeObjectURL(url);
    };

    const handleOpenCanvas = () => {
      if (cd.kind === "ask" && cd.markdown) {
        window.dispatchEvent(
          new CustomEvent("llm-system-event", {
            detail: {
              event: "ask_mode_context",
              markdown: cd.markdown,
              title: cd.title,
              chatSessionId,
            },
          }),
        );
      }
    };

    const subLabel =
      cd.kind === "ask" ? "Canvas · Markdown" : "Canvas · Journey";

    return (
      <div key={`canvas-btn-${message.id}`} className="canvasRefBtn">
        <div
          className="canvasRefBtn__text"
          role="button"
          tabIndex={0}
          onClick={handleOpenCanvas}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") handleOpenCanvas();
          }}
        >
          <div className="canvasRefBtn__title">{cd.title}</div>
          <div className="canvasRefBtn__sub">{subLabel}</div>
        </div>
        <div className="canvasRefBtn__actions">
          {cd.kind === "ask" && (
            <AppTooltip content="Download as Markdown">
              <span
                className="canvasRefBtn__action"
                role="button"
                tabIndex={0}
                onClick={handleDownload}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ")
                    handleDownload(e as unknown as React.MouseEvent);
                }}
              >
                <img
                  src={downloadIcon}
                  alt="Download"
                  width={18}
                  height={18}
                  aria-hidden
                />
              </span>
            </AppTooltip>
          )}
        </div>
      </div>
    );
  };

  // Render a single message with formatting support
  const renderMessage = (message: ChatMessage) => {
    // MCP UI message (dynamic form from backend)
    if (message.type === "MCP_UI") {
      // quickActions are ask-mode-only suggestions. Suppress them when the
      // current session is in agent mode so they don't clutter the journey chat.
      if (!isAskModeSelected) {
        try {
          const parsed = JSON.parse(message.content ?? "{}") as { uiKind?: string };
          if (parsed.uiKind === "quickActions") return null;
        } catch {
          // ignore parse errors — fall through to normal rendering
        }
      }
      return (
        <div
          key={message.id}
          className="app-chat__message app-chat__message--assistant"
          role="article"
        >
          <McpRenderer
            response={{ type: "MCP_UI", content: message.content }}
            chatSessionId={chatSessionId}
            projectId={projectId}
            onAppendPPTArtifact={onAppendPPTArtifact}
            onGeneratePPTFailed={() =>
              setPptErrorToast({
                title: "Error",
                message: "Failed to generate PPT",
              })
            }
            onAddUserMessageOnly={onAddUserMessageOnly}
            onAddAssistantMessageOnly={onAddAssistantMessageOnly}
            onHitlSubmit={async (providedInputs, hitlMeta) => {
              if (isChatMessageSendBlocked) return;
              if (!hitlMeta?.request_id) return;
              try {
                await postHitlResponse({
                  request_id: hitlMeta.request_id,
                  workflow_id: hitlMeta.workflow_id ?? undefined,
                  step_id: hitlMeta.step_id ?? undefined,
                  tool_name: hitlMeta.tool_name ?? undefined,
                  scenario: hitlMeta.scenario ?? "missing_input",
                  usecase: "ams",
                  provided_inputs: providedInputs,
                });
                useHitlStore.getState().setPending(null);
              } catch (error) {
                console.error("Failed to send HITL response:", error);
              }
            }}
            onConfirmSubmit={async (responseText) => {
              if (isChatMessageSendBlocked) return;
              if (onSendMessage && responseText.trim()) {
                try {
                  await onSendMessage(
                    responseText,
                    selectedModel,
                    streamOptions,
                  );
                } catch (error) {
                  console.error("Failed to send MCP form response:", error);
                }
              }
            }}
          />
          {(() => {
            const src = trailingReactionsAfterMcpId.get(message.id);
            if (!src || !shouldShowReactions(src)) return null;
            return renderAssistantReactionBar(src);
          })()}
        </div>
      );
    }

    // Artifact message (PPT, DOCX, PDF, etc.) - direct tool invocation result or history from tools service
    if (message.type === "artifact" && message.artifactType) {
      const msgWithKey = message as ChatMessage & { key?: string };
      const artifactName = msgWithKey.key
        ? String(msgWithKey.key).split("/").pop()
        : message.fileName ||
          `Generated ${getArtifactTypeLabel(message.artifactType)}`;
      return (
        <ArtifactCard
          key={message.id}
          messageId={message.id}
          fileName={artifactName || "download"}
          artifactType={message.artifactType}
          url={message.url}
          minioBucketName={message.minioBucketName}
          documentPath={message.documentPath}
          chatSessionId={chatSessionId}
          projectId={projectId}
        />
      );
    }

    if (message.role === "user") {
      const hasFileUploads =
        message.fileUploads && message.fileUploads.length > 0;
      const hasContent = message.content && message.content.trim();
      const fileUploads = message.fileUploads ?? [];
      return (
        <div
          key={message.id}
          className={`app-chat__message app-chat__message--${message.role}`}
        >
          {hasContent && (
            <p className="app-chat__message-text">
              {maskSecrets(message.content)}
            </p>
          )}
          {hasFileUploads && (
            <div className="fileBubbles">
              {fileUploads.map((f, i) => (
                <FileBubbleWithDownload
                  key={`${f.fileName}-${i}`}
                  file={f}
                  chatSessionId={chatSessionId}
                  projectId={projectId}
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    // Assistant messages - check for structured data first
    if (
      message.structuredData?.steps &&
      message.structuredData.steps.length > 0
    ) {
      // Render structured steps UI
      const stepsContent = (
        <div
          className={`app-chat__message app-chat__message--${message.role} ${
            message.isStreaming ? "app-chat__message--streaming" : ""
          }`}
        >
          {message.reasoningThread && message.reasoningThread.length > 0 && (
            <ThinkingThread entries={message.reasoningThread} />
          )}
          <StepsRenderer steps={message.structuredData.steps} />
          {message.isStreaming && (
            <span
              className="app-chat__message-cursor"
              aria-hidden="true"
            ></span>
          )}
          {showReactionsOnAssistantBubble(message) &&
            renderAssistantReactionBar(message)}
        </div>
      );

      // Pass postMetadataText for structured steps as well
      const postMetadataText = message.postMetadataText || "";

      // Wrap with form plugin (always enabled for metadata detection)
      return (
        <FormMessagePlugin
          key={message.id}
          message={message}
          postMetadataText={postMetadataText}
          renderedPostContent={
            postMetadataText ? (
              <MarkdownRenderer content={postMetadataText} />
            ) : undefined
          }
          onConversationTitleDetected={handleConversationTitleDetected}
          onFormResponse={async (responseText) => {
            if (isChatMessageSendBlocked) return;
            // Send form response directly to API as a user message
            // Don't display in input box, just send it
            if (onSendMessage && responseText.trim()) {
              try {
                await onSendMessage(responseText, selectedModel, streamOptions);
              } catch (error) {
                console.error("Failed to send form response:", error);
              }
            }
          }}
          onMetadataSubmit={(messageId) => {
            onMetadataSubmit?.(messageId);
          }}
          projectId={projectId}
          chatSessionId={chatSessionId}
          onAppendPPTArtifact={onAppendPPTArtifact}
          onGeneratePPTFailed={() =>
            setPptErrorToast({
              title: "Error",
              message: "Failed to generate PPT",
            })
          }
          onAddUserMessageOnly={onAddUserMessageOnly}
          onActivateGeneratePPTLock={(msgId) =>
            setActiveToolLock({ messageId: msgId, toolName: "generate_ppt" })
          }
          onReleaseToolLock={() => setActiveToolLock(null)}
        >
          {stepsContent}
        </FormMessagePlugin>
      );
    }

    // 🔥 NEW ARCHITECTURE: Render parts sequentially (preserves stream order)
    // Forms are already registered via metadata-detected events in useSession
    if (message.parts && message.parts.length > 0) {
      // Get all forms for this message from LLMFormContext (formState is from top-level hook)
      const messageForms = formState.forms.filter(
        (f) => f.messageId === message.id,
      );
      const visibleMessageForms = messageForms.filter(
        (f) => !isMetadataSingleHiddenOnly(f),
      );
      const hasMetadataForms =
        visibleMessageForms.length > 0 && !message.isStreaming;
      const hasTextParts = message.parts.some(
        (part) => part.type === "text" && part.value.trim().length > 0,
      );
      const shouldShowAskCanvasFallbackText =
        !hasTextParts &&
        !(message.content && message.content.trim().length > 0) &&
        message.canvasData?.kind === "ask";

      const messageContent = (
        <div
          key={message.id}
          className={`app-chat__message app-chat__message--${message.role} ${
            message.isStreaming ? "app-chat__message--streaming" : ""
          }`}
        >
          {/* Reasoning thread: collapsible thinking steps from system_generated events */}
          {message.reasoningThread && message.reasoningThread.length > 0 && (
            <ThinkingThread entries={message.reasoningThread} />
          )}
          {/* Fallback: render message.content first if first part is metadata (text was lost) */}
          {message.content &&
            message.content.trim().length > 0 &&
            message.parts[0]?.type === "metadata" && (
              <div className="app-chat__message-content">
                <MarkdownRenderer content={message.content} />
              </div>
            )}
          {/* Fallback: render message.content when there are no parts at all
              (e.g. upload rejected by guardrails before any SSE content arrived) */}
          {message.content &&
            message.content.trim().length > 0 &&
            message.parts.length === 0 && (
              <div className="app-chat__message-content">
                <MarkdownRenderer content={message.content} />
              </div>
            )}
          {shouldShowAskCanvasFallbackText && (
            <div className="app-chat__message-content">
              <MarkdownRenderer content="I added a detailed markdown response in Canvas. You can open it from the card below." />
            </div>
          )}
          {/* Render parts in stream order (text first, metadata below) */}
          {message.parts.map((part, index) => {
            const key =
              part.type === "metadata"
                ? `meta-${message.id}-${part.value.instanceId || index}`
                : `${part.type}-${message.id}-${index}`;

            if (part.type === "text") {
              return (
                <div key={key} className="app-chat__message-content">
                  <MarkdownRenderer content={part.value || "\u00A0"} />
                </div>
              );
            }

            if (part.type === "link") {
              return (
                <div key={key} className="app-chat__message-content">
                  <LinkCard links={part.value} />
                </div>
              );
            }

            if (part.type === "metadata") {
              // ConversationTitle-only (single HIDDEN field): do not render any form block in chat — title is synced via session effect
              if (isMetadataSingleHiddenOnly(part.value)) {
                return null;
              }
              const instanceId =
                part.value.instanceId || `form_${message.id}_${index}`;
              const formId = `form-${message.id}-${instanceId}`;

              return (
                <div key={key} className="app-chat__message-form">
                  <DynamicFormRenderer
                    formId={formId}
                    messageId={message.id}
                    onFormSubmit={async (responseText) => {
                      if (isChatMessageSendBlocked) return;
                      if (onSendMessage && responseText.trim()) {
                        try {
                          await onSendMessage(
                            responseText,
                            selectedModel,
                            streamOptions,
                          );
                        } catch (error) {
                          console.error("Failed to send form response:", error);
                        }
                      }
                    }}
                    onAddUserMessageOnly={onAddUserMessageOnly}
                    onConversationTitleDetected={
                      handleConversationTitleDetected
                    }
                    projectId={projectId}
                    chatSessionId={chatSessionId}
                    onAppendPPTArtifact={onAppendPPTArtifact}
                    onGeneratePPTFailed={() =>
                      setPptErrorToast({
                        title: "Error",
                        message: "Failed to generate PPT",
                      })
                    }
                    onActivateGeneratePPTLock={(msgId: string) =>
                      setActiveToolLock({
                        messageId: msgId,
                        toolName: "generate_ppt",
                      })
                    }
                    onReleaseToolLock={() => setActiveToolLock(null)}
                  />
                </div>
              );
            }

            return null;
          })}

          {/* Render global CTA button after all metadata parts */}
          {hasMetadataForms && (
            <div
              key={`global-cta-${message.id}`}
              className="app-chat__message-form-wrapper"
            >
              <GlobalMetadataSubmit
                allForms={visibleMessageForms}
                onFormSubmit={async (responseText) => {
                  if (isChatMessageSendBlocked) return;
                  if (onSendMessage && responseText.trim()) {
                    try {
                      await onSendMessage(
                        responseText,
                        selectedModel,
                        streamOptions,
                      );
                      // Mark metadata as submitted
                      if (onMetadataSubmit) {
                        onMetadataSubmit(message.id);
                      }
                    } catch (error) {
                      console.error("Failed to send form response:", error);
                    }
                  }
                }}
              />
            </div>
          )}

          {message.isStreaming && (
            <span
              className="app-chat__message-cursor"
              aria-hidden="true"
            ></span>
          )}
          {renderCanvasButton(message)}
          {showReactionsOnAssistantBubble(message) &&
            renderAssistantReactionBar(message)}
        </div>
      );

      return <React.Fragment key={message.id}>{messageContent}</React.Fragment>;
    }

    // FALLBACK: Old architecture (backward compatibility)
    // Render pre-metadata text, form, and post-metadata text in correct order
    const preMetadataText = message.preMetadataText || "";
    const postMetadataText = message.postMetadataText || "";
    const hasMetadata = !!(preMetadataText || postMetadataText);

    // Fallback to content if pre/post metadata not available (backward compatibility)
    const contentToFormat = message.content || "";

    const messageContent = (
      <div
        className={`app-chat__message app-chat__message--${message.role} ${
          message.isStreaming ? "app-chat__message--streaming" : ""
        }`}
      >
        {/* Reasoning thread: collapsible thinking steps from system_generated events */}
        {message.reasoningThread && message.reasoningThread.length > 0 && (
          <ThinkingThread entries={message.reasoningThread} />
        )}
        {/* Text before metadata - render with markdown support */}
        {hasMetadata && preMetadataText && (
          <div className="app-chat__message-content">
            <MarkdownRenderer content={preMetadataText || "\u00A0"} />
          </div>
        )}

        {/* Show content if no metadata separation (backward compatibility) - render with markdown support */}
        {!hasMetadata && (
          <div className="app-chat__message-content">
            <MarkdownRenderer content={contentToFormat || "\u00A0"} />
          </div>
        )}

        {message.isStreaming && (
          <span className="app-chat__message-cursor" aria-hidden="true"></span>
        )}
        {renderCanvasButton(message)}
        {showReactionsOnAssistantBubble(message) &&
          renderAssistantReactionBar(message)}
      </div>
    );

    // Wrap with form plugin (always enabled for metadata detection)
    // Pass post-metadata text separately so it renders after forms
    return (
      <React.Fragment key={message.id}>
        <FormMessagePlugin
          key={message.id}
          message={message}
          postMetadataText={hasMetadata ? postMetadataText : undefined}
          renderedPostContent={
            hasMetadata && postMetadataText ? (
              <MarkdownRenderer content={postMetadataText} />
            ) : undefined
          }
          onConversationTitleDetected={handleConversationTitleDetected}
          onFormResponse={async (responseText) => {
            if (isChatMessageSendBlocked) return;
            // Send form response directly to API as a user message
            // Don't display in input box, just send it
            if (onSendMessage && responseText.trim()) {
              try {
                await onSendMessage(responseText, selectedModel, streamOptions);
              } catch (error) {
                console.error("Failed to send form response:", error);
              }
            }
          }}
          onMetadataSubmit={(messageId) => {
            onMetadataSubmit?.(messageId);
          }}
          projectId={projectId}
          chatSessionId={chatSessionId}
          onAppendPPTArtifact={onAppendPPTArtifact}
          onGeneratePPTFailed={() =>
            setPptErrorToast({
              title: "Error",
              message: "Failed to generate PPT",
            })
          }
          onAddUserMessageOnly={onAddUserMessageOnly}
          onActivateGeneratePPTLock={(msgId) =>
            setActiveToolLock({ messageId: msgId, toolName: "generate_ppt" })
          }
          onReleaseToolLock={() => setActiveToolLock(null)}
        >
          {messageContent}
        </FormMessagePlugin>
      </React.Fragment>
    );
  };

  const customEventMessages = useMemo(() => {
    if (!chatSessionId) return [];
    return customEventMessagesByChat[chatSessionId] ?? [];
  }, [customEventMessagesByChat, chatSessionId]);

  // Memoize the combined and sorted list of messages
  const allMessages = useMemo(() => {
    const standardMsgs = messages.map((m, index) => ({
      type: "standard" as const,
      data: m,
      order: index,
      ts:
        m.timestamp instanceof Date
          ? m.timestamp.getTime()
          : new Date(m.timestamp || 0).getTime(),
    }));
    const customMsgs = customEventMessages.map((m) => ({
      type: "custom" as const,
      data: m,
      order: Number.MAX_SAFE_INTEGER,
      ts: m.timestamp,
    }));
    const warningMsgs = contextSwitchWarnings.map((w) => ({
      type: "warning" as const,
      data: w,
      order: Number.MAX_SAFE_INTEGER,
      ts: w.createdAt,
    }));
    const selectionMsgs = contextSelectionHistory.map((m) => ({
      type: "selection" as const,
      data: m,
      order: Number.MAX_SAFE_INTEGER,
      ts: m.timestamp,
    }));

    // Preserve incoming order for normal chat messages (/history order),
    // while non-standard cards use timestamp ordering. If timestamps tie,
    // keep warning/selection cards before standard stream responses.
    return [...standardMsgs, ...customMsgs, ...warningMsgs, ...selectionMsgs].sort((a, b) => {
      if (a.type === "standard" && b.type === "standard") {
        return a.order - b.order;
      }
      if (a.ts !== b.ts) {
        return a.ts - b.ts;
      }

      const typePriority: Record<string, number> = {
        warning: 0,
        selection: 1,
        custom: 2,
        standard: 3,
      };
      return (typePriority[a.type] ?? 99) - (typePriority[b.type] ?? 99);
    });
  }, [messages, customEventMessages, contextSwitchWarnings, contextSelectionHistory]);

  // Fix 4: refresh version list when a new version is saved from the diagram view
  useEffect(() => {
    const handleVersionSaved = () => {
      if (!showVersionHistoryRef.current || !journeyId) return;
      setVersionsLoading(true);
      getJourneyVersions(journeyId)
        .then((result) => setVersions(result.versions ?? []))
        .catch((err) =>
          console.warn(
            "[ChatPanel] Failed to refresh versions after save:",
            err,
          ),
        )
        .finally(() => setVersionsLoading(false));
    };
    window.addEventListener("journey-version-saved", handleVersionSaved);
    return () =>
      window.removeEventListener("journey-version-saved", handleVersionSaved);
  }, [journeyId, getJourneyVersions]);

  const handleRestoreVersion = useCallback(
    async (v: JourneyVersionItem) => {
      if (isChatMessageSendBlocked) return;
      if (!journeyId || restoringVersionId) return;
      setRestoringVersionId(v.journey_version_id);
      try {
        const result = await getJourneyVersion(journeyId, v.journey_version_id);
        const raw = result.snapshot_json ?? {};
        const doc = normalizeStrategyFlowDocument(raw);
        setDocument(doc);
        setShowVersionHistory(false);
      } catch (err) {
        console.warn("[ChatPanel] Failed to restore version:", err);
      } finally {
        setRestoringVersionId(null);
      }
    },
    [
      isChatMessageSendBlocked,
      journeyId,
      restoringVersionId,
      getJourneyVersion,
      setDocument,
    ],
  );

  const handleToggleVersionHistory = useCallback(async () => {
    const next = !showVersionHistory;
    setShowVersionHistory(next);
    if (!next || !journeyId) return;
    setVersionsLoading(true);
    try {
      const result = await getJourneyVersions(journeyId);
      setVersions(result.versions ?? []);
    } catch (err) {
      console.warn("[ChatPanel] Failed to load versions:", err);
    } finally {
      setVersionsLoading(false);
    }
  }, [showVersionHistory, journeyId, getJourneyVersions]);

  return (
    <aside className="app-chat">
      {/* Chat header */}
      <div className="app-chat__header">
        <div className="app-chat__header-left">
          <span className="app-chat__header-title">{headerTitle}</span>
        </div>
        <div className="app-chat__header-actions">
          <button
            type="button"
            className={`app-chat__header-icon-btn${
              showVersionHistory ? " app-chat__header-icon-btn--active" : ""
            }`}
            aria-label={
              showVersionHistory ? "Show chat" : "Show version history"
            }
            aria-pressed={showVersionHistory}
            onClick={() => {
              void handleToggleVersionHistory();
            }}
          >
            <img
              src={showVersionHistory ? chatIcon : timeIcon}
              alt=""
              width="18"
              height="18"
            />
          </button>
          <button
            type="button"
            className="app-chat__header-icon-btn"
            aria-label="Close chat"
            onClick={() => onCloseChat?.()}
          >
            <img src={arrowClose} alt="" width="12" />
          </button>
        </div>
      </div>

      {/* Message area */}
      <div className="app-chat__messages" ref={messagesContainerRef}>
        {showVersionHistory ? (
          <div className="flex flex-col gap-2 p-2">
            <p className="text-xs font-medium uppercase tracking-wider text-text-secondary mb-4">
              Version History
            </p>
            {versionsLoading ? (
              <div className="flex items-center justify-center py-8">
                <EllipseLoader size={48} speed={2} />
              </div>
            ) : versions.length === 0 ? (
              <p className="py-8 text-center text-sm text-text-primary">
                No versions saved yet.
              </p>
            ) : (
              versions.map((v) => (
                <div
                  key={v.journey_version_id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Restore Version ${v.version_number}`}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl bg-bg-elevated border border-border-default px-3 py-3 transition-colors hover:bg-bg-muted${
                    restoringVersionId === v.journey_version_id
                      ? " opacity-60 pointer-events-none"
                      : ""
                  }`}
                  onClick={() => {
                    void handleRestoreVersion(v);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ")
                      void handleRestoreVersion(v);
                  }}
                >
                  <div
                    className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-bg-muted"
                    aria-hidden
                  >
                    <img src={timeIcon} alt="" width={18} height={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text-primary">
                      Version {v.version_number}
                    </p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {formatVersionDate(v.created_at)}
                    </p>
                  </div>
                  <span
                    className="flex-shrink-0 text-lg text-text-secondary"
                    aria-hidden
                  >
                    <LuChevronRight className="w-4 h-4 text-text-secondary" />
                  </span>
                </div>
              ))
            )}
          </div>
        ) : allMessages.length > 0 ? (
          <>
            {allMessages.map((item) => {
              if (item.type === "standard") {
                return renderMessage(item.data);
              }

              if (item.type === "custom") {
                return (
                  <div
                    key={item.data.id}
                    className="app-chat__message app-chat__message--user app-chat__message--user-left"
                    role="article"
                  >
                    <p className="app-chat__message-text">{item.data.content}</p>
                  </div>
                );
              }

              if (item.type === "warning") {
                const safeReason = sanitizeGuardrailReason(item.data.reason || "");
                const isResolved = !!(item.data.confirmed || item.data.declined);
                // Phase 3 — project-scoped context switches send
                // ``actions = ["snap_back", "new_chat"]``. Everything else
                // (confidential, legacy paths) falls back to Yes / No.
                const useSnapBackVariant =
                  Array.isArray(item.data.actions) &&
                  item.data.actions.includes("snap_back") &&
                  item.data.actions.includes("new_chat");
                return (
                  <div
                    key={item.data.id}
                    style={{
                      margin: "8px 12px 0 12px",
                      padding: "12px",
                      border: "1px solid var(--color-border-default)",
                      borderRadius: 10,
                      background: "var(--color-background-subtle, #f8fafb)",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: "var(--color-text-primary)",
                        marginBottom: 12,
                        whiteSpace: "pre-wrap",
                        lineHeight: 1.4,
                      }}
                    >
                      {`${item.data.warningMessage}${
                        safeReason ? `\n\nReason: ${safeReason}` : ""
                      }`}
                    </div>
                    {useSnapBackVariant ? (
                      <div className="button-group" style={{ margin: 0 }}>
                        <button
                          type="button"
                          className="button-group__option active"
                          disabled={isResolved}
                          onClick={() => {
                            void handleSnapBackContextSwitch(item.data);
                          }}
                        >
                          <div className="button-group__title">Snap back</div>
                        </button>
                        <button
                          type="button"
                          className="button-group__option"
                          disabled={isResolved}
                          onClick={() => {
                            void handleOpenNewChatFromContextSwitch(item.data);
                          }}
                        >
                          <div className="button-group__title">
                            Create new project
                          </div>
                        </button>
                      </div>
                    ) : (
                      <div className="button-group" style={{ margin: 0 }}>
                        <button
                          type="button"
                          className="button-group__option active"
                          disabled={isResolved}
                          onClick={() => {
                            void handleProceedContextSwitch(item.data);
                          }}
                        >
                          <div className="button-group__title">
                            Yes, proceed
                          </div>
                        </button>
                        <button
                          type="button"
                          className="button-group__option"
                          disabled={isResolved}
                          onClick={() => handleDeclineContextSwitch(item.data)}
                        >
                          <div className="button-group__title">
                            No, stay here
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={item.data.id}
                  className="app-chat__message app-chat__message--user"
                  style={{ margin: "8px 12px 0 12px" }}
                >
                  <p className="app-chat__message-text">{item.data.label}</p>
                </div>
              );
            })}
            {/* Thinking loader - shown when streaming or when tools (e.g. Generate PPT) are running */}
            {(activeStreamsProp > 0 || isThinkingFromTools) && (
              <div
                className="app-chat__thinking-loader"
                aria-live="polite"
                aria-label={thinkingLoaderText}
              >
                <div className="app-chat__thinking-loader__spinner-wrapper">
                  <img
                    src={loaderIcon}
                    alt=""
                    className="app-chat__thinking-loader__spinner-icon"
                  />
                </div>
                <span className="app-chat__thinking-loader__text">
                  {thinkingLoaderText}
                </span>
              </div>
            )}
            {/* Scroll anchor for auto-scroll */}
            <div ref={messagesEndRef} />
          </>
        ) : previewEmptyState ? (
          previewEmptyState
        ) : isAgentCreationTab ? (
          <div className="app-chat__message app-chat__message--assistant">
            <p className="app-chat__message-text">
              Create an agent to automate tasks, generate insights, and support
              your workflows. Customize its behavior, knowledge, and
              capabilities to get consistent, goal-driven results.
            </p>
          </div>
        ) : null}
      </div>

      {/* Input area */}
      <div className="app-chat__input-wrapper">
        <div
          className={`chatTextareaContainer shadow-sm
            ${isToolLockActive ? "chatTextareaContainer--locked" : ""} 
            ${canSend ? "active" : ""}
          `}
        >
          <input
            ref={fileInputRef}
            id="chatFileUpload"
            type="file"
            multiple
            hidden
            className="app-chat__file-input"
            onChange={handleFileSelect}
            accept=".pdf,.doc,.docx,.xlsx,.xls,.xlsm,.xlsb,.csv,.ppt,.pptx,.html,.htm,.bpmn,.txt"
            aria-label="File upload"
            disabled={areChatControlsDisabled}
          />
          {selectedFiles.length > 0 && (
            <div className="filePreviewContainer">
              {selectedFiles.map((file, i) => (
                <div className="filePreviewCard" key={`${file.name}-${i}`}>
                  <img
                    src={fileIcon}
                    alt=""
                    width={24}
                    height={24}
                    aria-hidden
                  />
                  <div>
                    <div className="fileName">{file.name}</div>
                    <div className="fileType">{file.type || "File"}</div>
                  </div>
                  <button
                    type="button"
                    className="filePreviewCard__remove"
                    onClick={() => handleRemoveFile(i)}
                    aria-label={`Remove ${file.name}`}
                    disabled={areChatControlsDisabled}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            className="chatTextarea"
            placeholder={
              isCollabChat ? COLLAB_CHAT_LOCK_PLACEHOLDER : "Ask anything"
            }
            value={inputText}
            onChange={(e) => {
              if (isTextAreaDisabled) return;
              // The hook intercepts and masks any newly-typed credentials
              // before storing — `inputText` is always safe to persist.
              setInputText(e.target.value);
            }}
            onKeyDown={handleInputKeyDown}
            disabled={isTextAreaDisabled}
            rows={1}
          />
          <SecretMaskedNotification
            event={secretNotification}
            onDismiss={dismissSecretNotification}
            className="mx-3 mt-1 self-start"
          />
          <div className="chatUtilityRow">
            <div className="leftUtilities">
              <Dropdown
                options={AGENT_OPTIONS}
                value={selectedAgent}
                onChange={(value) => setSelectedAgent(value)}
                disabled={areChatControlsDisabled}
                size="sm"
                dropdownDirection="auto"
                className="!w-auto chat-agent-dropdown"
                panelClassName="chat-agent-dropdown__panel"
              />
              <BrainModelMenu
                value={selectedModel}
                onChange={setSelectedModel}
                intelligentDigitalBrain={intelligentDigitalBrain}
                onIntelligentDigitalBrainChange={setIntelligentDigitalBrain}
                reinventionBrain={reinventionBrain}
                onReinventionBrainChange={setReinventionBrain}
                disabled={areChatControlsDisabled}
                dropdownDirection="auto"
              />
            </div>
            <div className="chatUtilityRow__spacer" aria-hidden="true" />
            <div className="rightUtilities">
              {isCollabChat && (
                <AppTooltip content={COLLAB_CHAT_LOCK_REASON}>
                  <span
                    aria-label="Why messaging is disabled"
                    style={{
                      fontSize: "11px",
                      color: "var(--color-text-secondary)",
                      border: "1px solid var(--color-border-default)",
                      borderRadius: "9999px",
                      padding: "2px 8px",
                      lineHeight: 1.4,
                      userSelect: "none",
                      cursor: "help",
                      whiteSpace: "nowrap",
                    }}
                  >
                    Collab chat locked
                  </span>
                </AppTooltip>
              )}
              <button
                type="button"
                className="bubbleIcon"
                aria-label="Attach file"
                onClick={handleFileUploadClick}
                disabled={areChatControlsDisabled}
              >
                <img src={plusIcon} alt="" width="18" height="18" />
              </button>
              <button
                type="button"
                className={`bubbleIcon sendBubble sendBtn ${canSend ? "active" : ""}`}
                aria-label="Send"
                onClick={handleSend}
                disabled={areChatControlsDisabled || !canSend}
              >
                <img
                  src={sendIcon}
                  className="sendIcon"
                  alt=""
                  width="10"
                  height="14"
                />
              </button>
            </div>
          </div>
        </div>
      </div>
      {pptErrorToast && (
        <Toast
          title={pptErrorToast.title}
          message={pptErrorToast.message}
          variant="error"
          onClose={() => setPptErrorToast(null)}
        />
      )}
      {toolLockToast && (
        <Toast
          title={toolLockToast.title}
          message={toolLockToast.message}
          variant="info"
          onClose={() => setToolLockToast(null)}
        />
      )}
      {copyToast && (
        <Toast
          title={copyToast.title}
          message={copyToast.message}
          variant={copyToast.variant}
          onClose={() => setCopyToast(null)}
        />
      )}
    </aside>
  );
};

// Outer component that provides LLMFormProvider context
const ChatPanel: React.FC<ChatPanelProps> = (props) => {
  return (
    <LLMFormProvider>
      <ChatPanelContent {...props} />
    </LLMFormProvider>
  );
};

export default ChatPanel;
