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
import { createPortal } from "react-dom";
import { BsCheck } from "react-icons/bs";
import { LuChevronRight } from "react-icons/lu";

import {
  API_BASE_URL,
  postHitlResponse,
  useAddChatHistoryProjectContext,
  useGetChatSessionHistory,
  useGetJourneyById,
  useGetJourneyVersion,
  useGetJourneyVersions,
  useGetPresignedArtifactUrl,
  useRemoveChatHistoryProjectContext,
  useRenameChatSession,
  type JourneyVersionItem,
} from "../api/session-api";
import { useVersionDraft } from "../hooks/useVersionDraft";
import { useVersionRestore } from "../hooks/useVersionRestore";
import { versionHistoryMsgToChatMessage } from "../hooks/sessionHelpers";
import { useHitlStore } from "../stores/useHitlStore";
import { authFetch } from "../api/auth-fetch";
import { useEntitySyncStore } from "../stores/useEntitySyncStore";
import { useTabMetadataStore } from "../stores/useTabMetadataStore";
import { useJourneyDraftDirtyStore } from "../stores/useJourneyDraftDirtyStore";
import {
  emitAssistantThinkingStart,
  emitAssistantThinkingStop,
  isEventForActiveChat,
  type ChatScopedEventDetail,
} from "../events/chatEvents";
import type { ChatMessage, FileUploadItem } from "../hooks/useSession";
import { maskSecrets } from "../chat/utils/secretMasking";
import { resolveChatModel } from "../utils/resolveChatModel";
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
  DEFAULT_TAB_MODEL,
  useTabUiStore,
} from "../stores";
import { getAssistantMessageCopyText } from "../utils/assistantMessageCopy";
import { validateFiles } from "../utils/validation";
import {
  getInitializingJourneyDocument,
} from "../utils/journeyFlowTypes";

import BrainModelMenu from "./BrainModelMenu";
import AppTooltip from "./AppTooltip";
import { LinkCard } from "./chat/LinkCard";
import { MarkdownRenderer } from "./chat/MarkdownRenderer";
import StepsRenderer from "./chat/StepsRenderer";
import ThinkingThread from "./chat/ThinkingThread";
import UnsavedDraftModal from "./UnsavedDraftModal";
import VersionLabelDialog from "./VersionLabelDialog";
import VersionListPanel from "./VersionListPanel";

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
    options?: { askMode?: boolean | null },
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
  /** Called instead of onAddFileUploadMessages when on a draft tab (no session yet). Creates the session then uploads. */
  onFirstFileUpload?: (
    files: File[],
    content: string,
    resolvedModel: string,
    projectId: string | undefined,
    askMode: boolean,
  ) => void;
  startTextStreamOnly?: (
    content: string,
    onStreamComplete?: () => void,
    options?: { askMode?: boolean | null },
  ) => void;
  onStartUploadStream?: () => void;
  processSSEMessage?: (event: import("../hooks/useSSE").SSEMessage) => void;
  clearUploadStreaming?: () => void;
  onFailUploadStream?: () => void;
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
  /** Boundary message DB UUID from history load — restores the context-added icon without a second API call. */
  initialBoundaryMessageId?: string | null;
  isTemplateNoEdit: boolean;
  /** Template history is view-only; restoring versions is not supported yet. */
  isTemplateChat?: boolean;
  /** The approved/published version for a template — highlighted in the version list. */
  approvedVersionId?: string | null;
  templateStatus?: string | null;
  /** Server-side active_version_id from the journey entity, used to seed version context on page load (Phase 11). */
  journeyActiveVersionId?: string | null;
  /** Server-side active_version_label from the journey entity (chat header on resume). */
  journeyActiveVersionLabel?: string | null;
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
  onFirstFileUpload,
  startTextStreamOnly,
  onStartUploadStream,
  processSSEMessage,
  clearUploadStreaming,
  onFailUploadStream,
  onAppendPPTArtifact,
  onAddUserMessageOnly,
  onAddAssistantMessageOnly,
  isAgentCreationTab = false,
  previewEmptyState,
  initialAgent,
  initialModel,
  isReadOnly = false,
  initialBoundaryMessageId,
  isTemplateNoEdit,
  isTemplateChat = false,
  approvedVersionId,
  templateStatus,
  journeyActiveVersionId,
  journeyActiveVersionLabel,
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
  // Pending boundary DB UUID awaiting UI-ID resolution (messages not yet loaded).
  const pendingBoundaryIdRef = useRef<{
    chatSessionId: string;
    boundaryId: string;
  } | null>(null);
  // Always-current snapshot of the messages prop, readable inside async callbacks
  // without adding messages to effect/callback dependency arrays.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  // IDs of session-worker messages captured each time versionMessages is set from
  // an API snapshot. The newMessages overlay in allMessages uses this to exclude
  // "stale" session-worker messages (e.g. version-mode user/assistant messages that
  // are still in the worker's array but must not leak into a different context view).
  const sessionSnapshotIdsRef = useRef<Set<string>>(new Set());
  const [chatContextUpdatingMessageId, setChatContextUpdatingMessageId] =
    useState<string | null>(null);
  const [contextActionToast, setContextActionToast] = useState<{
    messageId: string;
    type: "added" | "removed";
  } | null>(null);
  const contextActionToastTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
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
  const [isJourneyExecutionPaused, setIsJourneyExecutionPaused] =
    useState(false);
  // Stores the last active executing label so it can be restored on resume.
  const lastExecutingLabelRef = useRef("Executing...");
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [versions, setVersions] = useState<JourneyVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  // Active version ID is stored in the tab metadata store (in-memory Zustand).
  // It survives tab switches within the same page load but resets to null on
  // page refresh — so the user always lands on live context after a reload (by design).
  const setTabActiveVersionId = useTabMetadataStore((s) => s.setActiveVersionId);
  const setTabActiveVersionSeq = useTabMetadataStore((s) => s.setActiveVersionSeq);
  const setTabIsVersionViewMode = useTabMetadataStore((s) => s.setIsVersionViewMode);
  const setTabIsVersionHistoryOpen = useTabMetadataStore((s) => s.setIsVersionHistoryOpen);
  const activeVersionId = useTabMetadataStore(
    (s) => (chatSessionId ? (s.tabs[chatSessionId]?.activeVersionId ?? null) : null),
  );
  const isVersionViewMode = useTabMetadataStore(
    (s) => (chatSessionId ? (s.tabs[chatSessionId]?.isVersionViewMode ?? false) : false),
  );
  const setActiveVersionId = useCallback(
    (versionId: string | null) => {
      if (chatSessionId) setTabActiveVersionId(chatSessionId, versionId);
    },
    [chatSessionId, setTabActiveVersionId],
  );
  const setIsVersionViewMode = useCallback(
    (isView: boolean) => {
      if (chatSessionId) setTabIsVersionViewMode(chatSessionId, isView);
    },
    [chatSessionId, setTabIsVersionViewMode],
  );

  /** True when the active version has at least one is_draft=true message. */
  const [versionHasDraftMessages, setVersionHasDraftMessages] = useState(false);
  /** Local dirty: chat edits since last history refresh (before refresh detection). */
  const [hasLocalChatDirty, setHasLocalChatDirty] = useState(false);
  /** Live journey draft is_draft from GET/PUT /draft (canvas unsaved). */
  const journeyDraftIsDirty = useJourneyDraftDirtyStore((s) => s.isDirty);
  const setJourneyDraftDirty = useJourneyDraftDirtyStore((s) => s.setDirty);
  const hasUnsavedChanges =
    hasLocalChatDirty || versionHasDraftMessages || journeyDraftIsDirty;
  /** Header title for the active/viewed version (from save event, resume label, or version list). */
  const [activeVersionLabel, setActiveVersionLabel] = useState<string | null>(
    null,
  );

  const journeyId = useCanvasSessionStore((s) => s.journeyId);
  const getJourneyVersions = useGetJourneyVersions();
  const getJourneyVersion = useGetJourneyVersion();
  const getJourneyById = useGetJourneyById();
  /** Refreshed live version ID — overrides the stale session-seeded journeyActiveVersionId. */
  const [refreshedLiveVersionId, setRefreshedLiveVersionId] = useState<string | null>(null);
  /** Version-scoped message list. Non-null while a version is active. Null only on initial session load. */
  const [versionMessages, setVersionMessages] = useState<ChatMessage[] | null>(null);
  const getChatSessionHistory = useGetChatSessionHistory();
  const addChatHistoryProjectContext = useAddChatHistoryProjectContext();
  const removeChatHistoryProjectContext = useRemoveChatHistoryProjectContext();
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(
    null,
  );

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
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedAgent, setSelectedAgent] = useState(initialAgent || "Agent");
  // Prevent cross-tab bleed: only persist selected agent after this tab has
  // resolved its own initial value from history/store.
  const selectedAgentHydratedChatIdRef = useRef<string | null>(null);
  const [selectedModel, setSelectedModel] = useState(
    initialModel?.trim() || DEFAULT_TAB_MODEL,
  );
  const [intelligentDigitalBrain, setIntelligentDigitalBrain] = useState(false);
  const [reinventionBrain, setReinventionBrain] = useState(true);
  const [customEventMessagesByChat, setCustomEventMessagesByChat] = useState<
    Record<string, { id: string; content: string; timestamp: number }[]>
  >({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const ensureTabUi = useTabUiStore((s) => s.ensureTabUi);
  const setChatInputDraft = useTabUiStore((s) => s.setChatInputDraft);
  const getChatInputDraft = useTabUiStore((s) => s.getChatInputDraft);
  const setTabSelectedAgent = useTabUiStore((s) => s.setSelectedAgent);
  const getTabSelectedAgent = useTabUiStore((s) => s.getSelectedAgent);
  const setTabSelectedModel = useTabUiStore((s) => s.setSelectedModel);
  const getTabSelectedModel = useTabUiStore((s) => s.getSelectedModel);
  const getMetadataFormValues = useTabContentStore(
    (s) => s.getMetadataFormValues,
  );
  const setMetadataFormValues = useTabContentStore(
    (s) => s.setMetadataFormValues,
  );
  const setBoundaryMessageId = useTabContentStore(
    (s) => s.setBoundaryMessageId,
  );
  const setBoundaryUiMessageId = useTabContentStore(
    (s) => s.setBoundaryUiMessageId,
  );
  const getBoundaryUiMessageId = useTabContentStore(
    (s) => s.getBoundaryUiMessageId,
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
    const nextAgent = initialAgent?.trim() || "Agent";
    if (!chatSessionId) {
      setSelectedAgent(nextAgent);
      return;
    }
    const persistedAgent = getTabSelectedAgent(chatSessionId)?.trim();
    // When initialAgent is resolved from history (explicitly "Ask" or "Agent"), it takes
    // precedence over the in-memory persisted value which may have been defaulted to "Agent"
    // before history finished loading.
    const resolvedAgent = initialAgent?.trim()
      ? nextAgent
      : persistedAgent || nextAgent;
    setSelectedAgent(resolvedAgent);
    setTabSelectedAgent(chatSessionId, resolvedAgent);
    selectedAgentHydratedChatIdRef.current = chatSessionId;
  }, [
    chatSessionId,
    initialAgent,
    getTabSelectedAgent,
    setTabSelectedAgent,
  ]);

  useEffect(() => {
    const nextModel = initialModel?.trim() || DEFAULT_TAB_MODEL;
    if (!chatSessionId) {
      setSelectedModel(nextModel);
      return;
    }
    if (selectedAgentHydratedChatIdRef.current !== chatSessionId) {
      return;
    }
    const persistedModel = getTabSelectedModel(chatSessionId)?.trim();
    // When initialModel is resolved from history (or home navigation), it takes
    // precedence over the in-memory persisted value which may have been defaulted
    // before history finished loading.
    const resolvedModel =
      initialModel?.trim() ? nextModel : persistedModel || nextModel;
    setSelectedModel(resolvedModel);
    setTabSelectedModel(chatSessionId, resolvedModel);
  }, [
    chatSessionId,
    initialModel,
    getTabSelectedModel,
    setTabSelectedModel,
  ]);

  const handleModelChange = useCallback(
    (value: string) => {
      setSelectedModel(value);
      if (!chatSessionId) return;
      setTabSelectedModel(chatSessionId, value);
    },
    [chatSessionId, setTabSelectedModel],
  );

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

  const {
    showDraftModal,
    setShowDraftModal,
    isDraftCommitting,
    draftResolutionCallbackRef,
    handleDraftModalCommit,
    handleDraftModalDiscard,
    handleDraftModalCancel,
    showLabelDialog,
    handleLabelConfirm,
    handleLabelCancel,
  } = useVersionDraft({
    chatSessionId: chatSessionId ?? null,
    journeyId,
    activeVersionId,
    setActiveVersionId,
    setIsVersionViewMode,
    setVersionMessages,
    setVersionHasDraftMessages,
    setHasLocalChatDirty,
    messagesRef,
    sessionSnapshotIdsRef,
    setActiveVersionLabel,
  });

  const { handleViewVersion, handleRestoreVersion, handleExitVersionView } = useVersionRestore({
    chatSessionId: chatSessionId ?? null,
    journeyId,
    activeVersionId,
    isVersionViewMode,
    setActiveVersionId,
    setIsVersionViewMode,
    messagesRef,
    setVersionMessages,
    setVersionHasDraftMessages,
    hasUnsavedChanges,
    sessionSnapshotIdsRef,
    setRestoringVersionId,
    setShowVersionHistory,
    onRestoreError: (title, message) =>
      setCopyToast({ title, message, variant: 'error' }),
    draftResolutionCallbackRef,
    setShowDraftModal,
    isTemplateChat,
    setHasLocalChatDirty,
    setActiveVersionLabel,
    activeVersionLabel,
  });

  // Phase 11: on session resume, if the server reported an active version, seed
  // the version context. History is already in messages; canvas draft is loaded
  // by useHierarchicalJourneyFlow (bare GET) — do not fetch draft again here.
  useEffect(() => {
    if (!journeyActiveVersionId || !chatSessionId || !journeyId) return;

    const chatHasDraft = messages.some(
      (m) => (m as { isDraft?: boolean }).isDraft === true,
    );
    setVersionHasDraftMessages(chatHasDraft);

    // Only seed version id once; if the user has already switched versions, skip id write.
    if (activeVersionId !== null) return;

    setActiveVersionId(journeyActiveVersionId);
    setIsVersionViewMode(false);
    setActiveVersionLabel(journeyActiveVersionLabel ?? null);
    setVersionMessages(messages);
    setHasLocalChatDirty(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    journeyActiveVersionId,
    journeyActiveVersionLabel,
    chatSessionId,
    journeyId,
    activeVersionId,
    setActiveVersionId,
    setIsVersionViewMode,
    setVersionMessages,
    setVersionHasDraftMessages,
  ]);

  // Silently pre-fetch versions on mount so the status bar shows "V{n}" without
  // requiring the user to open the version history panel first.
  useEffect(() => {
    if (!journeyId || versions.length > 0) return;
    getJourneyVersions(journeyId)
      .then((result) => { setVersions(result.versions ?? []); })
      .catch(() => { /* non-critical — status bar just won't show version */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journeyId]);

  // Sync active version seq to the tab store so the status bar can display "V{n}".
  useEffect(() => {
    if (!chatSessionId) return;
    let seq: number | null = null;
    if (activeVersionId) {
      seq = versions.find((v) => v.journey_version_id === activeVersionId)?.version_seq ?? null;
    } else if (versions.length > 0) {
      seq = Math.max(...versions.map((v) => v.version_seq));
    }
    setTabActiveVersionSeq(chatSessionId, seq);
  }, [chatSessionId, activeVersionId, versions, setTabActiveVersionSeq]);

  const effectiveReadOnly = isReadOnly || isVersionViewMode;

  /**
   * Read-only capture: block chat edits when viewing a version (or other RO modes).
   * The header (clock / close) and version list panel are always allowed — they are
   * navigation controls, not chat authoring. The version list must be interactive
   * even before isVersionViewMode is true so the eye button can trigger it.
   */
  const blockReadOnlyInteraction = useCallback(
    (e: React.SyntheticEvent) => {
      if (!effectiveReadOnly) return;
      const target = e.target;
      if (!(target instanceof Element)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (target.closest(".app-chat__header")) {
        return;
      }
      if (target.closest(".version-list-panel")) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    },
    [effectiveReadOnly],
  );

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

      const evName = d.event as string | undefined;
      const evStatus = d.eventStatus as string | undefined;

      // Journey paused — switch spinner label to "Paused..."
      if (
        evName === "journey_run_paused" ||
        evStatus === "journey_run_paused"
      ) {
        setIsJourneyExecutionPaused(true);
        setThinkingLoaderText("Paused...");
        return;
      }

      // Journey resumed — restore the last active executing label
      if (
        evName === "journey_run_resumed" ||
        evStatus === "journey_run_resumed"
      ) {
        setIsJourneyExecutionPaused(false);
        setThinkingLoaderText(lastExecutingLabelRef.current);
        return;
      }

      // Journey completed/failed — clear paused state
      if (
        evName === "journey_run_completed" ||
        evStatus === "journey_run_completed" ||
        evName === "journey_run_failed" ||
        evStatus === "journey_run_failed"
      ) {
        setIsJourneyExecutionPaused(false);
        return;
      }

      if (d.event !== "agent_activity") return;
      if (isDocExportThinking) return;
      const label = formatThinkingLoaderLabel(d.eventStatus);
      // Only store executing-style labels (not paused/idle) for resume restore.
      if (!isJourneyExecutionPaused) {
        lastExecutingLabelRef.current = label;
        setThinkingLoaderText(label);
      }
    };
    window.addEventListener("llm-system-event", handler);
    return () => window.removeEventListener("llm-system-event", handler);
  }, [
    chatSessionId,
    formatThinkingLoaderLabel,
    isDocExportThinking,
    isJourneyExecutionPaused,
  ]);

  // Auto-trigger PPT generation when IH signals a completed generate_ppt task.
  // Reuses the manual "Generate PPT" button path (same /v1/tools/invoke call,
  // loading indicator, artifact tile and error toast) — no user click required.
  const autoPptInFlightRef = useRef(false);
  useEffect(() => {
    autoPptInFlightRef.current = false;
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
            setPptErrorToast({
              title: "Error",
              message: "Failed to generate PPT",
            });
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
            setPptErrorToast({
              title: "Error",
              message: "Failed to generate PPT",
            });
          }
        } catch {
          setPptErrorToast({
            title: "Error",
            message: "Failed to generate PPT",
          });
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
    setIsJourneyExecutionPaused(false);
    lastExecutingLabelRef.current = "Executing...";
  }, [chatSessionId]);

  // Fix 3: reset version panel when switching tabs
  useEffect(() => {
    setShowVersionHistory(false);
    setJourneyDraftDirty(false);
    setHasLocalChatDirty(false);
    setVersionHasDraftMessages(false);
  }, [chatSessionId, setJourneyDraftDirty]);

  // Sync version history panel open state to the tab store so AppShell can read it.
  useEffect(() => {
    if (chatSessionId) setTabIsVersionHistoryOpen(chatSessionId, showVersionHistory);
  }, [chatSessionId, showVersionHistory, setTabIsVersionHistoryOpen]);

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
  }, [messages, isStreaming, chatSessionId, showVersionHistory]);

  // const handleRefreshChat = () => {
  // Refresh chat logic - can be wired to reset/refresh session if needed
  // TODO: Implement refresh logic if needed
  // };

  // const handleCloseChat = () => {
  //   onCloseChat?.();
  // };

  const isCollabChat = tabChatType === "collab-chat";
  const isChatMessageSendBlocked =
    isReadOnly || isVersionViewMode || isCollabChat || isTemplateNoEdit;
  const hasProjectCreated = Boolean(projectId);
  const _hasProjectContextBinding = Boolean(projectId && chatSessionId);

  useEffect(() => {
    setChatContextBoundaryMessageId(null);
    setChatContextBoundaryUiMessageId(null);
    setChatContextUpdatingMessageId(null);
    pendingBoundaryIdRef.current = null;

    if (!chatSessionId || !projectId) return;

    const applyBoundaryId = (boundaryId: string) => {
      // Always persist to store so reopen-tab path can read it from cache.
      setBoundaryMessageId(chatSessionId, boundaryId);
      // Prefer persisted per-tab UI selection when available.
      const persistedUiId = getBoundaryUiMessageId(chatSessionId);
      if (persistedUiId) {
        setChatContextBoundaryMessageId(boundaryId);
        setChatContextBoundaryUiMessageId(persistedUiId);
        boundaryUiIdCacheRef.current[chatSessionId] = persistedUiId;
        return;
      }
      // Direct UUID match — history messages always use real UUIDs as ids.
      const directMatch = messagesRef.current.some((m) => m.id === boundaryId);
      if (directMatch) {
        setChatContextBoundaryMessageId(boundaryId);
        setChatContextBoundaryUiMessageId(boundaryId);
        setBoundaryUiMessageId(chatSessionId, boundaryId);
        return;
      }
      // Cached UI ID from same-page session (temp frontend IDs path).
      const cachedUiId = boundaryUiIdCacheRef.current[chatSessionId];
      if (cachedUiId) {
        setChatContextBoundaryMessageId(boundaryId);
        setChatContextBoundaryUiMessageId(cachedUiId);
        setBoundaryUiMessageId(chatSessionId, cachedUiId);
        return;
      }
      // Messages not yet loaded — defer UUID direct match.
      setChatContextBoundaryMessageId(boundaryId);
      pendingBoundaryIdRef.current = { chatSessionId, boundaryId };
    };

    // Use boundary ID passed from history load when available (no extra API call needed).
    if (initialBoundaryMessageId) {
      applyBoundaryId(initialBoundaryMessageId);
      return;
    }

    // Fallback: fetch history to get boundary_message_id.
    void getChatSessionHistory(chatSessionId).then((historyResult) => {
      const boundaryId = historyResult.boundary_message_id;
      if (!boundaryId) return;
      applyBoundaryId(boundaryId);
    });
  }, [
    chatSessionId,
    projectId,
    initialBoundaryMessageId,
    getChatSessionHistory,
    getBoundaryUiMessageId,
    setBoundaryMessageId,
    setBoundaryUiMessageId,
  ]);

  // Resolve the pending boundary UI-ID once messages have loaded.
  useEffect(() => {
    const pending = pendingBoundaryIdRef.current;
    if (!pending || pending.chatSessionId !== chatSessionId) return;
    if (messages.length === 0) return;
    pendingBoundaryIdRef.current = null;
    const directMatch = messages.some((m) => m.id === pending.boundaryId);
    if (directMatch) {
      setChatContextBoundaryUiMessageId(pending.boundaryId);
      boundaryUiIdCacheRef.current[pending.chatSessionId] = pending.boundaryId;
      setBoundaryUiMessageId(pending.chatSessionId, pending.boundaryId);
    }
  }, [messages, chatSessionId, setBoundaryUiMessageId]);

  useEffect(() => {
    const handleBoundaryRemoved = (e: Event) => {
      const detail = (
        e as CustomEvent<{ chatSessionId: string; projectId: string }>
      ).detail;
      if (!detail?.chatSessionId) return;
      if (detail.chatSessionId === chatSessionId) {
        setChatContextBoundaryMessageId(null);
        setChatContextBoundaryUiMessageId(null);
        delete boundaryUiIdCacheRef.current[detail.chatSessionId];
        setBoundaryMessageId(detail.chatSessionId, null);
        setBoundaryUiMessageId(detail.chatSessionId, null);
      }
    };
    window.addEventListener(
      "project-context-boundary-removed",
      handleBoundaryRemoved,
    );
    return () =>
      window.removeEventListener(
        "project-context-boundary-removed",
        handleBoundaryRemoved,
      );
  }, [chatSessionId, setBoundaryMessageId, setBoundaryUiMessageId]);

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
      const uiAssistantMessages = messages.filter(
        (m) => m.role === "assistant",
      );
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
      const lastAssistantMessage =
        assistantHistory[assistantHistory.length - 1];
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
        const cleaned = stripProjectIdFragments(
          paragraphLines.join(" ").trim(),
        );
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
  const shouldShowProjectContextAction = hasProjectCreated && isAskModeSelected;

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
            setBoundaryMessageId(chatSessionId, null);
            setBoundaryUiMessageId(chatSessionId, null);
          }
          window.dispatchEvent(
            new CustomEvent("project-saved", { detail: { projectId } }),
          );
          if (contextActionToastTimeoutRef.current)
            clearTimeout(contextActionToastTimeoutRef.current);
          setContextActionToast({
            messageId: assistantMsg.id,
            type: "removed",
          });
          contextActionToastTimeoutRef.current = setTimeout(
            () => setContextActionToast(null),
            1500,
          );
          return;
        }

        const boundaryMessageId =
          await resolvePersistedBoundaryMessageId(assistantMsg);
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
          setBoundaryMessageId(chatSessionId, response.boundary_message_id);
          setBoundaryUiMessageId(chatSessionId, assistantMsg.id);
        }
        // Notify the Project Details panel to re-fetch so the new context appears.
        window.dispatchEvent(
          new CustomEvent("project-saved", { detail: { projectId } }),
        );
        if (contextActionToastTimeoutRef.current)
          clearTimeout(contextActionToastTimeoutRef.current);
        setContextActionToast({ messageId: assistantMsg.id, type: "added" });
        contextActionToastTimeoutRef.current = setTimeout(
          () => setContextActionToast(null),
          1500,
        );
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
      setBoundaryMessageId,
      setBoundaryUiMessageId,
    ],
  );

  // Listen for `send-user-prompt` events fired by canvas quickActions /
  // recordView primaryAction. Click submits the prompt as if the user typed it.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ prompt?: string }>).detail;
      const prompt = (detail?.prompt ?? "").trim();
      if (!prompt) return;
      if (isReadOnly || isCollabChat) return;
      if (isLoading || isActivelyStreaming) return;
      if (!onSendMessage) return;
      void onSendMessage(prompt, selectedModel, { askMode: isAskModeSelected });
    };
    window.addEventListener("send-user-prompt", handler);
    return () => window.removeEventListener("send-user-prompt", handler);
  }, [
    isReadOnly,
    isCollabChat,
    isLoading,
    isActivelyStreaming,
    onSendMessage,
    selectedModel,
    isAskModeSelected,
  ]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          provided_inputs?: Record<string, unknown>;
          hitl?: {
            request_id?: string | null;
            workflow_id?: string | null;
            step_id?: string | null;
            tool_name?: string | null;
            scenario?: string | null;
          };
        }>
      ).detail;
      const providedInputs = detail?.provided_inputs;
      const hitl = detail?.hitl;
      if (!providedInputs || !hitl?.request_id) return;
      if (isChatMessageSendBlocked) return;
      void postHitlResponse({
        request_id: hitl.request_id,
        workflow_id: hitl.workflow_id ?? undefined,
        step_id: hitl.step_id ?? undefined,
        tool_name: hitl.tool_name ?? undefined,
        scenario: hitl.scenario ?? "missing_input",
        usecase: "ams",
        provided_inputs: providedInputs,
      }).then(
        () => useHitlStore.getState().setPending(null),
        (error) =>
          console.error("Failed to send HITL response (quickActions):", error),
      );
    };
    window.addEventListener("mcp-hitl-submit", handler);
    return () => window.removeEventListener("mcp-hitl-submit", handler);
  }, [isChatMessageSendBlocked]);

  const uploadFiles = useCallback(
    async (files: File[], message?: string) => {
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
      params.set("model", resolveChatModel(selectedModel));
      const url = `${API_BASE_URL}/v1/artifact/upload?${params.toString()}`;
      const res = await authFetch(url, {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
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

  const startFileUploadFlow = useCallback(async () => {
    if (isChatMessageSendBlocked) return;
    if (!chatSessionId || !onAddFileUploadMessages || !onStartUploadStream)
      return;
    const filesToUpload = [...selectedFiles];
    onAddFileUploadMessages(filesToUpload);
    setSelectedFiles([]);
    resetInputText();
    setChatInputDraft(chatSessionId, "");
    onStartUploadStream();
    try {
      await uploadFiles(filesToUpload);
    } catch (error) {
      console.error("File upload failed", error);
      onFailUploadStream?.();
    } finally {
      clearUploadStreaming?.();
    }
  }, [
    isChatMessageSendBlocked,
    projectId,
    chatSessionId,
    selectedFiles,
    onAddFileUploadMessages,
    onStartUploadStream,
    uploadFiles,
    clearUploadStreaming,
    onFailUploadStream,
  ]);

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
  const streamOptions = {
    askMode: isAskModeSelected,
    ...(activeVersionId !== null && !isVersionViewMode && { versionId: activeVersionId }),
  } as const;

  const handleSend = async () => {
    if (
      isChatMessageSendBlocked ||
      !canSend ||
      isLoading ||
      isActivelyStreaming
    )
      return;

    // Mark local dirty before refresh — any new chat activity counts as unsaved.
    if (activeVersionId !== null && !isVersionViewMode) {
      setHasLocalChatDirty(true);
    }

    const resolvedInput = resolveInputForSend(inputText).trim();

    // Ask mode + files: upload first (with SSE), then stream after upload completes
    if (selectedAgent === "Ask" && selectedFiles.length > 0) {
      if (onAddFileUploadMessages && onStartUploadStream) {
        const filesToUpload = [...selectedFiles];
        const content = resolvedInput;
        onAddFileUploadMessages(filesToUpload, content || undefined, false);
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) setChatInputDraft(chatSessionId, "");
        onStartUploadStream();
        try {
          await uploadFiles(filesToUpload, content || undefined);
        } catch (error) {
          console.error("File upload failed", error);
          onFailUploadStream?.();
          return;
        }
        // Only stream text separately when no message was sent with the upload.
        if (!content) {
          startTextStreamOnly?.(content, undefined, streamOptions);
        }
      } else if (onFirstFileUpload) {
        const filesToUpload = [...selectedFiles];
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) setChatInputDraft(chatSessionId, "");
        onFirstFileUpload(filesToUpload, resolvedInput, resolveChatModel(selectedModel), projectId, true);
      }
      return;
    }

    // Combined text + file flow — ONE user message, stream first THEN upload (sequential to avoid shared streamingMessageIdRef conflict)
    if (selectedFiles.length > 0 && inputText.trim().length > 0) {
      if (onAddFileUploadMessages && onStartUploadStream) {
        const filesToUpload = [...selectedFiles];
        const content = resolvedInput;

        onAddFileUploadMessages(filesToUpload, content, false);
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) {
          setChatInputDraft(chatSessionId, "");
        }
        onStartUploadStream();
        (async () => {
          try {
            await uploadFiles(filesToUpload, content);
          } catch (error) {
            console.error("File upload failed", error);
            onFailUploadStream?.();
          } finally {
            clearUploadStreaming?.();
          }
        })();
      } else if (onFirstFileUpload) {
        const filesToUpload = [...selectedFiles];
        const content = resolvedInput;
        setSelectedFiles([]);
        resetInputText();
        if (chatSessionId) setChatInputDraft(chatSessionId, "");
        onFirstFileUpload(filesToUpload, content, resolveChatModel(selectedModel), projectId, isAskModeSelected);
      }
      return;
    }

    // File-only flow
    if (selectedFiles.length > 0) {
      if (!onAddFileUploadMessages || !onStartUploadStream) {
        if (onFirstFileUpload) {
          const filesToUpload = [...selectedFiles];
          setSelectedFiles([]);
          onFirstFileUpload(filesToUpload, "", resolveChatModel(selectedModel), projectId, isAskModeSelected);
        }
        return;
      }
      await startFileUploadFlow();
      return;
    }

    if (inputText.trim().length > 0 && onSendMessage) {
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

      await onSendMessage(resolvedInput, selectedModel, streamOptions);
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
    isLoading ||
    isActivelyStreaming ||
    isToolLockActive ||
    isCollabChat ||
    isTemplateNoEdit;
  const isTextAreaDisabled =
    isLoading || isToolLockActive || isCollabChat || isTemplateNoEdit;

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

    // No reaction bar for project-init-only messages (save project: no visible content, opens step config)
    if (isProjectInitOnlyMessage(message)) {
      return false;
    }

    // No reaction bar for welcome messages (e.g., "Welcome! You are exploring...")
    if (message.content && message.content.trim().startsWith("Welcome! You are exploring")) {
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
    const isBoundarySelected =
      chatContextBoundaryUiMessageId === assistantMsg.id;
    const isContextUpdating = chatContextUpdatingMessageId === assistantMsg.id;
    const isContextJustAdded =
      contextActionToast?.messageId === assistantMsg.id &&
      contextActionToast.type === "added";
    const isContextJustRemoved =
      contextActionToast?.messageId === assistantMsg.id &&
      contextActionToast.type === "removed";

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
              showDuration
                ? `Response time ${durationSeconds}s`
                : "Response time"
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
            content={
              thumbVote === "down" ? "Remove thumbs down" : "Thumbs down"
            }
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
                src={
                  thumbVote === "down" ? thumbsDownFilledIcon : thumbsDownIcon
                }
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
            {isContextJustAdded
              ? "✓ Added to project source"
              : "Removed from project source"}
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
          const parsed = JSON.parse(message.content ?? "{}") as {
            uiKind?: string;
          };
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
            initialValues={message.submittedInputs}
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
              if (!responseText.trim()) return;

              // Legacy HITL path: text-only forms (no _hitl in MCP UI) still
              // route through the pending-store decision flow.
              const pendingHitl = useHitlStore.getState().pending;
              if (pendingHitl?.request_id) {
                try {
                  await postHitlResponse({
                    request_id: pendingHitl.request_id,
                    workflow_id: pendingHitl.workflow_id ?? undefined,
                    step_id: pendingHitl.step_id ?? undefined,
                    tool_name: pendingHitl.tool_name ?? undefined,
                    scenario: pendingHitl.scenario || undefined,
                    decision: responseText.trim(),
                    usecase: "ams",
                  });
                  useHitlStore.getState().setPending(null);
                } catch (error) {
                  console.error("Failed to send HITL decision:", error);
                }
                return;
              }

              if (onSendMessage) {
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
    // Use versionMessages as the display base whenever it is non-null:
    //   - version mode (activeVersionId !== null): version-scoped history
    //   - OC-override mode (activeVersionId === null, versionMessages !== null):
    //     clean OC history fetched after returning from version mode, preventing
    //     version-tagged messages from appearing in OC (Step 10 isolation).
    // In both cases append session-worker "live" messages not yet in the snapshot:
    //   - role=user:   newly submitted message (visible before DB round-trip)
    //   - isStreaming: live assistant streaming bubble
    //   - type=MCP_UI: live MCP form event from SSE
    let baseMessages: typeof messages;
    if (versionMessages !== null) {
      const versionIds = new Set(versionMessages.map((m) => m.id));
      // Only append session-worker messages that are genuinely new turn content:
      //   - role=user     → newly submitted message, visible immediately
      //   - isStreaming   → live assistant streaming bubble
      //   - role=assistant (not in snapshot) → completed assistant turn for the
      //                     current version session; kept here so the response
      //                     remains visible after streaming ends without requiring
      //                     a history refetch (mirrors OC behaviour)
      //   - type=MCP_UI   → live MCP form event from SSE
      // sessionSnapshotIdsRef contains message IDs present at version-switch time,
      // so only messages added during the current version session pass through.
      // This excludes conversation_title, journey_json, and other internal rows
      // because those are captured in the snapshot (or in versionIds) on switch.
      const newMessages = messages.filter(
        (m) =>
          !versionIds.has(m.id) &&
          !sessionSnapshotIdsRef.current.has(m.id) &&
          (m.role === "user" || m.isStreaming || m.role === "assistant" || m.type === "MCP_UI"),
      );
      baseMessages = [...versionMessages, ...newMessages];
    } else {
      baseMessages = messages;
    }

    const standardMsgs = baseMessages.map((m, index) => ({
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

    // Preserve incoming order for normal chat messages (/history order),
    // while custom event bubbles continue to use timestamp ordering.
    return [...standardMsgs, ...customMsgs].sort((a, b) => {
      if (a.type === "standard" && b.type === "standard") {
        return a.order - b.order;
      }
      return a.ts - b.ts;
    });
  }, [versionMessages, messages, customEventMessages]);

  // Refresh version list + apply chat context when a new version is saved from canvas.
  useEffect(() => {
    const handleVersionSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ versionId?: string; label?: string | null }>).detail;
      if (detail?.versionId) {
        setActiveVersionId(detail.versionId);
        setIsVersionViewMode(false);
        setHasLocalChatDirty(false);
        setJourneyDraftDirty(false);
        setActiveVersionLabel(
          detail.label && detail.label.trim().length > 0 ? detail.label : null,
        );
        // Bare refresh of history after save (no version query params).
        if (chatSessionId) {
          void getChatSessionHistory(chatSessionId)
            .then((histRes) => {
              const msgs = (histRes.messages ?? []).flatMap(versionHistoryMsgToChatMessage);
              setVersionMessages(msgs);
              sessionSnapshotIdsRef.current = new Set(
                (messagesRef.current ?? []).map((m) => m.id),
              );
              setVersionHasDraftMessages(
                (histRes.messages ?? []).some((m) => m.is_draft === true),
              );
            })
            .catch((err) =>
              console.warn("[ChatPanel] Failed to refresh history after save:", err),
            );
        }
        // Always refresh versions so the header can resolve label from the list
        // even when the version panel is closed.
        if (journeyId) {
          Promise.all([
            getJourneyVersions(journeyId),
            getJourneyById(journeyId).catch(() => null),
          ])
            .then(([result, journeyEntity]) => {
              const next = result.versions ?? [];
              setVersions(next);
              const match = next.find((v) => v.journey_version_id === detail.versionId);
              if (match) {
                setActiveVersionLabel(match.label ?? `Version ${match.version_seq}`);
              }
              if (journeyEntity?.active_version_id) {
                setRefreshedLiveVersionId(journeyEntity.active_version_id);
              }
            })
            .catch((err) =>
              console.warn(
                "[ChatPanel] Failed to refresh versions after save:",
                err,
              ),
            );
        }
      }
    };
    window.addEventListener("journey-version-saved", handleVersionSaved);
    return () =>
      window.removeEventListener("journey-version-saved", handleVersionSaved);
  }, [
    journeyId,
    getJourneyVersions,
    getJourneyById,
    chatSessionId,
    getChatSessionHistory,
    setActiveVersionId,
    setIsVersionViewMode,
    setJourneyDraftDirty,
  ]);

  const handleToggleVersionHistory = useCallback(async () => {
    // While viewing a version: first clock click re-opens the version list;
    // second click (list already open) exits View back to live.
    // Do not gate on unsaved here — peek navigation must stay available.
    if (isVersionViewMode) {
      if (!showVersionHistory) {
        setShowVersionHistory(true);
        if (!journeyId) return;
        setVersionsLoading(true);
        try {
          const [result, journeyEntity] = await Promise.all([
            getJourneyVersions(journeyId),
            getJourneyById(journeyId).catch(() => null),
          ]);
          setVersions(result.versions ?? []);
          if (journeyEntity?.active_version_id) setRefreshedLiveVersionId(journeyEntity.active_version_id);
        } catch (err) {
          console.warn("[ChatPanel] Failed to fetch journey versions:", err);
          setVersions([]);
        } finally {
          setVersionsLoading(false);
        }
        return;
      }
      await handleExitVersionView();
      return;
    }
    if (showVersionHistory) {
      setShowVersionHistory(false);
      return;
    }

    const openVersionList = async () => {
      setShowVersionHistory(true);
      if (!journeyId) return;
      setVersionsLoading(true);
      try {
        const [result, journeyEntity] = await Promise.all([
          getJourneyVersions(journeyId),
          getJourneyById(journeyId).catch(() => null),
        ]);
        setVersions(result.versions ?? []);
        if (journeyEntity?.active_version_id) setRefreshedLiveVersionId(journeyEntity.active_version_id);
      } catch (err) {
        console.warn("[ChatPanel] Failed to fetch journey versions:", err);
        setVersions([]);
      } finally {
        setVersionsLoading(false);
      }
    };

    // Live + unsaved + active version: resolve drafts before opening the list.
    // Skip for template sessions — reviewers/library users are read-only and have no real unsaved changes.
    if (activeVersionId !== null && hasUnsavedChanges && !isTemplateChat) {
      draftResolutionCallbackRef.current = openVersionList;
      setShowDraftModal(true);
      return;
    }

    await openVersionList();
  }, [
    showVersionHistory,
    journeyId,
    getJourneyVersions,
    getJourneyById,
    isVersionViewMode,
    handleExitVersionView,
    activeVersionId,
    hasUnsavedChanges,
    isTemplateChat,
    draftResolutionCallbackRef,
    setShowDraftModal,
  ]);

  // Get header title — prefer list match, then cached/resume label, else "Chat"
  const activeVersion = activeVersionId
    ? versions.find((v) => v.journey_version_id === activeVersionId)
    : null;
  const headerTitle = activeVersion
    ? (activeVersion.label ?? `Version ${activeVersion.version_seq}`)
    : activeVersionId && activeVersionLabel
      ? activeVersionLabel
      : "Chat";

  return (
    <aside
      className={`app-chat ${effectiveReadOnly ? "app-chat--readonly" : ""}`}
      aria-readonly={effectiveReadOnly}
      onClickCapture={blockReadOnlyInteraction}
      onDoubleClickCapture={blockReadOnlyInteraction}
      onMouseDownCapture={blockReadOnlyInteraction}
      onSubmitCapture={blockReadOnlyInteraction}
      onKeyDownCapture={blockReadOnlyInteraction}
    >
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
          <VersionListPanel
            versions={versions}
            versionsLoading={versionsLoading}
            activeVersionId={activeVersionId}
            liveActiveVersionId={refreshedLiveVersionId ?? journeyActiveVersionId ?? null}
            isVersionViewMode={isVersionViewMode}
            restoringVersionId={restoringVersionId}
            approvedVersionId={approvedVersionId}
            templateStatus={templateStatus}
            showRestoreAction={!isTemplateChat}
            onViewVersion={(v) => { void handleViewVersion(v); }}
            onRestoreVersion={(v) => { void handleRestoreVersion(v); }}
          />
        ) : allMessages.length > 0 ? (
          <>
            {allMessages.map((item) =>
              item.type === "standard" ? (
                <React.Fragment key={item.data.id}>
                  {renderMessage(item.data)}
                </React.Fragment>
              ) : (
                <div
                  key={item.data.id}
                  className="app-chat__message app-chat__message--user app-chat__message--user-left"
                  role="article"
                >
                  <p className="app-chat__message-text">{item.data.content}</p>
                </div>
              ),
            )}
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
            className={`chatTextarea ${isTemplateNoEdit ? "cursor-not-allowed" : ""}`}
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
                onChange={(value) => {
                  setSelectedAgent(value);
                  if (chatSessionId) {
                    setTabSelectedAgent(chatSessionId, value);
                  }
                }}
                disabled={areChatControlsDisabled}
                size="sm"
                dropdownDirection="auto"
                className="!w-auto chat-agent-dropdown"
                panelClassName="chat-agent-dropdown__panel"
              />
              <BrainModelMenu
                value={selectedModel}
                onChange={handleModelChange}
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
      {showDraftModal && (
        <UnsavedDraftModal
          isCommitting={isDraftCommitting}
          onCancel={handleDraftModalCancel}
          onDiscard={() => { void handleDraftModalDiscard(); }}
          onCommit={handleDraftModalCommit}
        />
      )}
      {showLabelDialog && (
        <VersionLabelDialog
          onConfirm={(label) => { void handleLabelConfirm(label); }}
          onCancel={handleLabelCancel}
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
