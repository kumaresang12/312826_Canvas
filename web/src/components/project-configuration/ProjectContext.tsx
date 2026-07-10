import { IconButton, Typography } from "@reinvention-ai/canvas-core";
import type { FC } from "react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { FiAlertOctagon, FiCopy, FiEdit2, FiSearch } from "react-icons/fi";
import { MdCheck, MdClose, MdDownload, MdInfo } from "react-icons/md";
import { RiAttachment2 } from "react-icons/ri";

import AppTooltip from "../AppTooltip";

import type {
  ProjectClientOption,
  ProjectIndustryOption,
} from "../../api/session-api";
import { useGetContextAttachmentUrl } from "../../api/session-api";
import { MAX_CONTEXT_ITEMS_PER_PROJECT } from "../../constants/projectLimits";
import { validateFiles } from "../../utils/validation";

const getFilesFromDataTransfer = (dataTransfer: DataTransfer): File[] => {
  const files: File[] = [];
  if (dataTransfer.files?.length) {
    files.push(...Array.from(dataTransfer.files));
  }
  if (files.length === 0 && dataTransfer.items?.length) {
    for (let i = 0; i < dataTransfer.items.length; i++) {
      const item = dataTransfer.items[i];
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
};

const formatFileSize = (bytes: number): string => {
  if (bytes >= 1024 * 1024) {
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10}MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)}KB`;
  }
  return `${bytes}B`;
};

const formatFileDate = (lastModified: number): string => {
  const date = new Date(lastModified);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
  }).format(date);
};

const fileKey = (file: File): string =>
  `${file.name}-${file.size}-${file.lastModified}`;

const contextTitle = (fileName: string): string => {
  const dot = fileName.lastIndexOf(".");
  if (dot <= 0) return fileName;
  return fileName.slice(0, dot);
};

const createContextId = (): string =>
  `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface PresetContextItem {
  id: string;
  title: string;
  description: string;
  dateLabel: string;
  status?: string;
  originalStatus?: string;
  attachmentLabels?: string[];
  contextId?: string;
  originalTitle?: string;
  originalDescription?: string;
  existingAttachments?: ProjectContextAttachmentMeta[];
  /** Files for upload when context was added via Add Context form (not added to uploadedFiles to avoid duplicate display) */
  files?: File[];
  chatSessionId?: string | null;
}

type ContextListItem =
  | {
      key: string;
      kind: "preset";
      id: string;
      title: string;
      description: string;
      dateLabel: string;
      status?: string;
      originalStatus?: string;
      attachmentLabels: string[];
      contextId?: string;
      originalTitle?: string;
      originalDescription?: string;
      existingAttachments?: ProjectContextAttachmentMeta[];
      files?: File[];
      chatSessionId?: string | null;
    }
  | {
      key: string;
      kind: "file";
      title: string;
      description: string;
      dateLabel: string;
      attachmentLabels: string[];
      fileIndex: number;
      contextId?: string;
    };

const DEFAULT_CONTEXT_ITEMS: PresetContextItem[] = [];

const stripAttachmentSizeSuffix = (label: string): string =>
  label.replace(/\s+\((?:\d+(?:\.\d+)?)(?:KB|MB|B)\)$/i, "").trim();

const normalizeContextAttachments = (
  attachmentLabels?: string | string[],
): string[] => {
  if (!attachmentLabels) return [];
  const labels = Array.isArray(attachmentLabels)
    ? attachmentLabels
    : [attachmentLabels];
  return labels
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label) => stripAttachmentSizeSuffix(label));
};

const attachmentMatchesLabel = (
  attachment: ProjectContextAttachmentMeta,
  normalizedLabel: string,
): boolean => {
  if (!normalizedLabel) return false;
  const displayLabel = stripAttachmentSizeSuffix(attachment.displayLabel ?? "");
  const fileName = stripAttachmentSizeSuffix(attachment.filename);
  return displayLabel === normalizedLabel || fileName === normalizedLabel;
};

const retainExistingAttachments = (
  attachments: ProjectContextAttachmentMeta[] | undefined,
  attachmentLabels: string[],
): ProjectContextAttachmentMeta[] => {
  if (!attachments || attachments.length === 0) return [];
  const normalizedLabels = new Set(
    normalizeContextAttachments(attachmentLabels),
  );
  return attachments.filter((attachment) => {
    const displayLabel = stripAttachmentSizeSuffix(
      attachment.displayLabel ?? "",
    );
    const fileName = stripAttachmentSizeSuffix(attachment.filename);
    return normalizedLabels.has(displayLabel) || normalizedLabels.has(fileName);
  });
};

const isContextLimitError = (message: string): boolean => {
  if (!message) return false;
  return (
    message.includes("contexts only") ||
    /^Only \d+ more context(?:s are| is) allowed\.$/.test(message)
  );
};

export interface ProjectContextPayloadItem {
  name: string;
  desc: string;
  files: string[];
  status?: string;
  originalStatus?: string;
  contextId?: string;
  originalName?: string;
  originalDesc?: string;
  existingAttachments?: ProjectContextAttachmentMeta[];
  dateLabel?: string;
  chatSessionId?: string | null;
}

export interface ProjectContextAttachmentMeta {
  filename: string;
  documentId?: string;
  displayLabel?: string;
  size?: number;
  /** MinIO object path — present for canvas-only attachments (no documentId). */
  objectPath?: string;
}

export interface ProjectContextData {
  client: string;
  industry: string;
  attachments?: File[];
  contexts?: ProjectContextPayloadItem[];
  emDocumentId?: string;
}

interface ProjectContextProps {
  data?: ProjectContextData;
  onChange?: (data: Partial<ProjectContextData>) => void;
  clientOptions?: ProjectClientOption[];
  industryOptions?: ProjectIndustryOption[];
  fullWidth?: boolean;
  showClientIndustry?: boolean;
  /** When set, we are editing an existing project and should init presetContexts from data.contexts */
  existingProjectId?: string;
  /** Increments to request opening the Add Context panel immediately. */
  openAddContextNonce?: number;
  /** Increments to request opening a specific existing context in edit mode. */
  openEditContextNonce?: number;
  /** Context id to edit when openEditContextNonce increments. */
  openEditContextId?: string;
  /** Optional title fallback to locate context when ids are not stable across views. */
  openEditContextTitle?: string;
  /** Called when the edit panel is successfully opened so the parent can clear any pending-action guard. */
  onEditContextOpened?: () => void;
  /** When incremented, resets the one-time init guard so fresh project data can re-initialize contexts. */
  refreshDataNonce?: number;
}

const ProjectContext: FC<ProjectContextProps> = ({
  data = {
    client: "",
    industry: "",
  },
  onChange,
  clientOptions: _clientOptions = [],
  industryOptions: _industryOptions = [],
  fullWidth: _fullWidth = false,
  showClientIndustry: _showClientIndustry = true,
  existingProjectId,
  openAddContextNonce = 0,
  openEditContextNonce = 0,
  openEditContextId,
  openEditContextTitle,
  onEditContextOpened,
  refreshDataNonce = 0,
}) => {
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tTooltip } = useTranslation('tooltips');
  const { t: tProject } = useTranslation('project');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>(
    data.attachments || [],
  );
  const [presetContexts, setPresetContexts] = useState<PresetContextItem[]>(
    DEFAULT_CONTEXT_ITEMS,
  );
  const [uploadError, setUploadError] = useState<string>("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [enabledContexts, setEnabledContexts] = useState<
    Record<string, boolean>
  >({});
  const [selectedContexts, setSelectedContexts] = useState<
    Record<string, boolean>
  >({});
  const [fileContextOverrides, setFileContextOverrides] = useState<
    Record<
      string,
      { title?: string; description?: string; attachmentLabel?: string }
    >
  >({});
  const [isAddContextPanelOpen, setIsAddContextPanelOpen] = useState(false);
  const [editingContextKey, setEditingContextKey] = useState<string | null>(
    null,
  );
  const [newContextName, setNewContextName] = useState("");
  const [newContextDescription, setNewContextDescription] = useState("");
  const [newContextFiles, setNewContextFiles] = useState<File[]>([]);
  const [isNewContextFileDragOver, setIsNewContextFileDragOver] =
    useState(false);
  const [addContextError, setAddContextError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addContextFileInputRef = useRef<HTMLInputElement>(null);
  const lastHandledOpenEditNonceRef = useRef(0);

  // Initialize attachments from props once.
  // After initialization, this component owns attachment state and propagates updates via onChange.
  // Re-syncing on every prop change can restore deleted items and cause UI flicker.
  const hasInitializedAttachmentsRef = useRef(false);
  useEffect(() => {
    if (hasInitializedAttachmentsRef.current) return;
    if (!data.attachments) return;
    setUploadedFiles(data.attachments);
    hasInitializedAttachmentsRef.current = true;
  }, [data.attachments]);

  // Initialize presetContexts from API data when loading existing project.
  // We only initialize ONCE (on first non-empty data.contexts load). After that, the component
  // owns presetContexts state and must not overwrite it — subsequent data.contexts changes are
  // driven by our own onChange feedback loop and would undo user edits (including deletes).
  // Component is remounted via key={existingProjectId} when the project changes, so one-time init is safe.
  const hasInitializedRef = useRef(false);
  const prevRefreshDataNonceRef = useRef(refreshDataNonce);
  // When the nonce changes, data.contexts is still stale (parent re-fetch hasn't completed).
  // We must NOT re-init from stale data (it would set hasInitializedRef=true, blocking the
  // fresh data that arrives one render later). Instead we skip that render and wait.
  const awaitingFreshDataRef = useRef(false);
  useEffect(() => {
    if (!existingProjectId) return;
    // refreshDataNonce increment signals a forced reload; skip this render and wait for
    // the parent's re-fetch to complete so data.contexts is actually fresh.
    if (prevRefreshDataNonceRef.current !== refreshDataNonce) {
      prevRefreshDataNonceRef.current = refreshDataNonce;
      hasInitializedRef.current = false;
      awaitingFreshDataRef.current = true;
      setPresetContexts([]);  // clear stale list while re-fetch is in progress
      // Also reset uploaded files so stale File objects don't show as duplicates
      // when isFileCoveredByPreset temporarily returns false with empty presets
      setUploadedFiles([]);
      hasInitializedAttachmentsRef.current = false;
      return;
    }
    // If we're waiting for fresh data, this render has the updated data.contexts — proceed.
    if (awaitingFreshDataRef.current) {
      awaitingFreshDataRef.current = false;
    }
    if (hasInitializedRef.current) return;
    const apiContexts = data.contexts;
    if (!apiContexts || apiContexts.length === 0) return;

    hasInitializedRef.current = true;

    const converted: PresetContextItem[] = apiContexts.map(
      (ctx: ProjectContextPayloadItem, index: number) => {
        const existingAttachments = Array.isArray(ctx.existingAttachments)
          ? ctx.existingAttachments
          : [];
        const attLabels =
          existingAttachments.length > 0
            ? existingAttachments.map(
                (attachment) => attachment.displayLabel ?? attachment.filename,
              )
            : Array.isArray(ctx.files)
              ? [...ctx.files]
              : [];
        return {
          id: `api-${index}-${Date.now()}`,
          title: ctx.name ?? "",
          description: ctx.desc ?? "",
          dateLabel: ctx.dateLabel ?? "—",
          status: ctx.status ?? "active",
          originalStatus: ctx.originalStatus ?? ctx.status ?? "active",
          attachmentLabels: Array.from(new Set(attLabels)),
          contextId: ctx.contextId,
          originalTitle: ctx.originalName ?? ctx.name ?? "",
          originalDescription: ctx.originalDesc ?? ctx.desc ?? "",
          existingAttachments,
          chatSessionId: ctx.chatSessionId ?? null,
        };
      },
    );
    setPresetContexts(converted);
    const nextSelected: Record<string, boolean> = {};
    const nextEnabled: Record<string, boolean> = {};
    converted.forEach((c) => {
      const key = `preset-${c.id}`;
      nextSelected[key] = false;
      nextEnabled[key] = (c.status ?? "active").toLowerCase() !== "inactive";
    });
    setSelectedContexts(nextSelected);
    setEnabledContexts(nextEnabled);
  }, [data.contexts, existingProjectId, refreshDataNonce]);

  const allContexts = useMemo<ContextListItem[]>(() => {
    const presetItems: ContextListItem[] = presetContexts.map((context) => ({
      key: `preset-${context.id}`,
      kind: "preset",
      id: context.id,
      title: context.title,
      description: context.description,
      dateLabel: context.dateLabel,
      status: context.status,
      originalStatus: context.originalStatus,
      attachmentLabels: context.attachmentLabels ?? [],
      contextId: context.contextId,
      originalTitle: context.originalTitle,
      originalDescription: context.originalDescription,
      existingAttachments: context.existingAttachments,
      files: context.files,
      chatSessionId: context.chatSessionId ?? null,
    }));

    const presetFiles = presetContexts.flatMap((c) => c.files ?? []);
    const presetAttachmentNames = presetContexts
      .map((c) => normalizeContextAttachments(c.attachmentLabels))
      .flat()
      .filter(Boolean);
    const isFileCoveredByPreset = (file: File) =>
      presetFiles.some(
        (p) => p === file || (p.name === file.name && p.size === file.size),
      ) ||
      presetAttachmentNames.some(
        (name) => file.name === name || file.name.endsWith(name),
      );

    const fileItems: ContextListItem[] = uploadedFiles
      .map((file, index) => ({ file, index }))
      .filter(({ file }) => !isFileCoveredByPreset(file))
      .map(({ file, index }) => {
        const key = `file-${fileKey(file)}`;
        const overrides = fileContextOverrides[key];

        return {
          key,
          kind: "file",
          title: overrides?.title ?? contextTitle(file.name),
          description:
            overrides?.description ??
            tProject("context?.messages?.uploadedFileDescription"),
          dateLabel: formatFileDate(file.lastModified),
          attachmentLabels: [
            overrides?.attachmentLabel ??
              `${file.name} (${formatFileSize(file.size)})`,
          ],
          fileIndex: index,
        };
      });

    return [...presetItems, ...fileItems];
  }, [presetContexts, uploadedFiles, fileContextOverrides]);

  useEffect(() => {
    setEnabledContexts((prev) => {
      const next: Record<string, boolean> = {};
      allContexts.forEach((context) => {
        next[context.key] = prev[context.key] ?? true;
      });
      return next;
    });

    setSelectedContexts((prev) => {
      const next: Record<string, boolean> = {};
      allContexts.forEach((context) => {
        // Default false: checkboxes are unchecked; selection is only for bulk actions
        next[context.key] = prev[context.key] ?? false;
      });
      return next;
    });
  }, [allContexts]);

  const visibleContexts = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return allContexts.filter((context) => {
      if (!query) return true;
      return (
        context.title.toLowerCase().includes(query) ||
        context.description.toLowerCase().includes(query) ||
        context.attachmentLabels.some((label) =>
          label.toLowerCase().includes(query),
        )
      );
    });
  }, [allContexts, searchText]);

  // Stable DB id of the context being edited — survives presetContext ID regeneration.
  const editingContextIdRef = useRef<string | null>(null);

  const editingContext = useMemo(() => {
    if (!editingContextKey) return null;
    // Primary lookup: by the React list key (fast, most cases).
    const byKey = allContexts.find((c) => c.key === editingContextKey);
    if (byKey) return byKey;
    // Fallback: presetContexts were rebuilt with new Date.now() IDs (e.g. after
    // contextRefreshNonce bumped).  Use the stable DB contextId to recover.
    if (editingContextIdRef.current) {
      const byId = allContexts.find(
        (c) => c.kind === "preset" && c.contextId === editingContextIdRef.current,
      );
      if (byId) {
        // Silently heal the stale key so subsequent renders use the new key.
        setEditingContextKey(byId.key);
        return byId;
      }
    }
    return null;
  }, [allContexts, editingContextKey]);

  const selectedContextItems = useMemo(
    () => allContexts.filter((context) => selectedContexts[context.key]),
    [allContexts, selectedContexts],
  );

  const contextPayloadItems = useMemo<ProjectContextPayloadItem[]>(
    () =>
      allContexts
        .map((context) => ({
          name: context.title.trim(),
          desc: context.description.trim(),
          files: normalizeContextAttachments(context.attachmentLabels),
          status: enabledContexts[context.key] === false ? "inactive" : "active",
          originalStatus:
            context.kind === "preset" ? context.originalStatus : undefined,
          contextId: context.kind === "preset" ? context.contextId : undefined,
          originalName:
            context.kind === "preset" ? context.originalTitle : undefined,
          originalDesc:
            context.kind === "preset" ? context.originalDescription : undefined,
          existingAttachments:
            context.kind === "preset"
              ? retainExistingAttachments(
                  context.existingAttachments,
                  context.attachmentLabels,
                )
              : undefined,
          dateLabel: context.dateLabel,
          chatSessionId:
            context.kind === "preset" ? context.chatSessionId ?? null : null,
        }))
        .filter(
          (context) =>
            context.name.length > 0 ||
            context.desc.length > 0 ||
            context.files.length > 0,
        ),
    [allContexts, enabledContexts],
  );

  const selectedContextCount = selectedContextItems.length;
  const showBulkActionsPopup =
    !isAddContextPanelOpen && selectedContextCount > 0;
  const hasAnyContexts = allContexts.length > 0;
  const hasVisibleContexts = visibleContexts.length > 0;
  const isContextLimitReached =
    allContexts.length >= MAX_CONTEXT_ITEMS_PER_PROJECT;
  const isCreateProjectMode = !existingProjectId;
  const showCreateProjectEmptyState =
    isCreateProjectMode && !isAddContextPanelOpen && !hasAnyContexts;

  useEffect(() => {
    if (!isContextLimitReached && isContextLimitError(uploadError)) {
      setUploadError("");
    }
  }, [isContextLimitReached, uploadError]);

  useEffect(() => {
    // Don't propagate an empty context list while awaiting a fresh fetch after a nonce reset —
    // that would wipe the parent's contextData.contexts and prevent re-initialization.
    if (awaitingFreshDataRef.current) return;
    onChange?.({ contexts: contextPayloadItems });
  }, [contextPayloadItems, onChange]);

  // Sync attachments for upload: preset files + standalone uploaded files
  const allAttachments = useMemo(() => {
    const presetFiles = presetContexts.flatMap((c) => c.files ?? []);
    return [...presetFiles, ...uploadedFiles];
  }, [presetContexts, uploadedFiles]);

  useEffect(() => {
    onChange?.({ attachments: allAttachments });
  }, [allAttachments, onChange]);

  const getContextAttachmentUrl = useGetContextAttachmentUrl();

  const handleDownloadAttachment = useCallback(
    async (objectPath: string, filename: string, contextId: string) => {
      if (!existingProjectId || !contextId) return;
      try {
        const { presigned_url } = await getContextAttachmentUrl({
          project_id: existingProjectId,
          context_id: contextId,
          object_path: objectPath,
        });
        const a = document.createElement("a");
        a.href = presigned_url;
        a.download = filename;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (err) {
        console.error("Failed to download attachment:", err);
      }
    },
    [existingProjectId, getContextAttachmentUrl],
  );

  const handleRemovePresetAttachment = useCallback(
    (presetId: string, attachmentIndex: number) => {
      setPresetContexts((prev) =>
        prev.map((context) => {
          if (context.id !== presetId) return context;

          const removedLabel =
            context.attachmentLabels?.[attachmentIndex] ?? "";
          const normalizedRemovedLabel =
            stripAttachmentSizeSuffix(removedLabel);

          const nextLabels = (context.attachmentLabels ?? []).filter(
            (_, idx) => idx !== attachmentIndex,
          );
          const nextFiles = (context.files ?? []).filter(
            (_, idx) => idx !== attachmentIndex,
          );
          const nextExistingAttachments = (
            context.existingAttachments ?? []
          ).filter(
            (attachment) =>
              !attachmentMatchesLabel(attachment, normalizedRemovedLabel),
          );

          return {
            ...context,
            attachmentLabels: nextLabels,
            files: nextFiles,
            existingAttachments: nextExistingAttachments,
          };
        }),
      );
    },
    [],
  );

  const _handleToggleContext = useCallback((key: string, enabled: boolean) => {
    setEnabledContexts((prev) => ({
      ...prev,
      [key]: !enabled,
    }));
  }, [tProject]);

  const handleCopyContext = useCallback(async (context: ContextListItem) => {
    const lines: string[] = [context.title];
    if (context.description.trim()) {
      lines.push(context.description.trim());
    }
    if (context.attachmentLabels.length > 0) {
      lines.push(
        `${tProject("context?.messages?.attachmentsPrefix")} ${context.attachmentLabels.join(", ")}`,
      );
    }
    const payload = lines.join("\n");

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(payload);
        setUploadError("");
      }
    } catch {
      setUploadError(tProject("context?.messages?.copyFailed"));
    }
  }, []);

  const handleSelectContext = useCallback((key: string, selected: boolean) => {
    setSelectedContexts((prev) => ({
      ...prev,
      [key]: !selected,
    }));
  }, []);

  const handleFileSelection = useCallback(
    (files: File[]) => {
      setUploadError("");
      const validation = validateFiles(uploadedFiles, files);

      if (!validation.valid) {
        setUploadError(validation.errors.join(" "));
        return;
      }

      const newFiles = [...uploadedFiles, ...files];
      setUploadedFiles(newFiles);
      // Attachments sync via useEffect
    },
    [uploadedFiles],
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      if (files.length > 0) {
        handleFileSelection(files);
      }
      e.target.value = "";
    },
    [handleFileSelection],
  );

  const handleBrowseClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const resetAddContextForm = useCallback(() => {
    setEditingContextKey(null);
    editingContextIdRef.current = null;
    setNewContextName("");
    setNewContextDescription("");
    setNewContextFiles([]);
    setIsNewContextFileDragOver(false);
    setAddContextError("");
  }, []);

  const handleOpenAddContextPanel = useCallback(() => {
    setUploadError("");
    resetAddContextForm();
    setIsAddContextPanelOpen(true);
  }, [resetAddContextForm]);

  useEffect(() => {
    if (openAddContextNonce <= 0) return;
    handleOpenAddContextPanel();
  }, [handleOpenAddContextPanel, openAddContextNonce]);

  const handleCancelAddContext = useCallback(() => {
    setIsAddContextPanelOpen(false);
    resetAddContextForm();
  }, [resetAddContextForm]);

  const handleNewContextFileSelection = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      setAddContextError("");

      const validation = validateFiles(newContextFiles, files);
      if (!validation.valid) {
        setAddContextError(validation.errors.join(" "));
        return;
      }

      setNewContextFiles((prev) => {
        const dedupe = new Map(prev.map((file) => [fileKey(file), file]));
        files.forEach((file) => dedupe.set(fileKey(file), file));
        return Array.from(dedupe.values());
      });
    },
    [newContextFiles],
  );

  const handleNewContextFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      handleNewContextFileSelection(files);
      e.target.value = "";
    },
    [handleNewContextFileSelection],
  );

  const handleNewContextBrowseClick = useCallback(() => {
    addContextFileInputRef.current?.click();
  }, []);

  const handleNewContextFileDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsNewContextFileDragOver(false);
      const files = getFilesFromDataTransfer(e.dataTransfer);
      handleNewContextFileSelection(files);
    },
    [handleNewContextFileSelection],
  );

  const handleNewContextFileDragOver = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer.types.includes("Files")) {
        e.dataTransfer.dropEffect = "copy";
      }
    },
    [],
  );

  const handleNewContextFileDragEnter = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer.types.includes("Files")) {
        setIsNewContextFileDragOver(true);
      }
    },
    [],
  );

  const handleNewContextFileDragLeave = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX;
      const y = e.clientY;
      if (
        x < rect.left ||
        x >= rect.right ||
        y < rect.top ||
        y >= rect.bottom
      ) {
        setIsNewContextFileDragOver(false);
      }
    },
    [],
  );

  const handleSubmitAddContext = useCallback(() => {
    if (
      !editingContext &&
      allContexts.length >= MAX_CONTEXT_ITEMS_PER_PROJECT
    ) {
      setAddContextError(
        tProject("context?.messages?.contextLimitReached", {
          max: MAX_CONTEXT_ITEMS_PER_PROJECT,
        }),
      );
      return;
    }

    const title = newContextName.trim();
    if (!title) {
      setAddContextError(tProject("context?.messages?.contextNameRequired"));
      return;
    }

    if (!editingContext && newContextFiles.length === 0) {
      setAddContextError(tProject("context?.messages?.contextFileRequiredForCreate"));
      return;
    }

    const description =
      newContextDescription.trim() || tProject("context?.messages?.noDescriptionProvided");
    const selectedAttachmentLabels = newContextFiles.map(
      (file) => `${file.name} (${formatFileSize(file.size)})`,
    );

    if (editingContext) {
      if (editingContext.kind === "preset") {
        setPresetContexts((prev) =>
          prev.map((context) =>
            context.id === editingContext.id
              ? {
                  ...context,
                  title,
                  description,
                  attachmentLabels:
                    selectedAttachmentLabels.length > 0
                      ? selectedAttachmentLabels
                      : context.attachmentLabels,
                  files:
                    newContextFiles.length > 0
                      ? newContextFiles
                      : context.files,
                  existingAttachments:
                    newContextFiles.length > 0
                      ? []
                      : context.existingAttachments,
                }
              : context,
          ),
        );
        if (newContextFiles.length > 0) {
          const selectedKeys = new Set(
            newContextFiles.map((file) => fileKey(file)),
          );
          setUploadedFiles((prev) =>
            prev.filter((file) => !selectedKeys.has(fileKey(file))),
          );
        }
      } else {
        setFileContextOverrides((prev) => ({
          ...prev,
          [editingContext.key]: {
            ...prev[editingContext.key],
            title,
            description,
            attachmentLabel:
              selectedAttachmentLabels[0] ??
              prev[editingContext.key]?.attachmentLabel ??
              editingContext.attachmentLabels[0],
          },
        }));
      }
    } else {
      const newContext: PresetContextItem = {
        id: createContextId(),
        title,
        description,
        dateLabel: formatFileDate(Date.now()),
        attachmentLabels: selectedAttachmentLabels,
        files: newContextFiles,
      };

      setPresetContexts((prev) => [newContext, ...prev]);
      if (newContextFiles.length > 0) {
        const selectedKeys = new Set(
          newContextFiles.map((file) => fileKey(file)),
        );
        setUploadedFiles((prev) =>
          prev.filter((file) => !selectedKeys.has(fileKey(file))),
        );
      }
    }

    setIsAddContextPanelOpen(false);
    resetAddContextForm();
  }, [
    allContexts.length,
    editingContext,
    newContextDescription,
    newContextFiles,
    newContextName,
    resetAddContextForm,
    tProject,
  ]);

  const handleEditContext = useCallback((context: ContextListItem) => {
    setEditingContextKey(context.key);
    // Remember the stable DB id so the fallback lookup in editingContext can
    // recover if presetContext IDs are regenerated while the panel is open.
    editingContextIdRef.current =
      context.kind === "preset" ? (context.contextId ?? null) : null;
    setNewContextName(context.title);
    setNewContextDescription(context.description);
    setNewContextFiles([]);
    setIsNewContextFileDragOver(false);
    setAddContextError("");
    setIsAddContextPanelOpen(true);
  }, []);

  useEffect(() => {
    if (openEditContextNonce <= 0) return;
    if (openEditContextNonce <= lastHandledOpenEditNonceRef.current) return;
    if (!openEditContextId && !openEditContextTitle) return;

    const normalizedTargetTitle = (openEditContextTitle ?? "")
      .trim()
      .toLowerCase();

    const targetContext = allContexts.find(
      (context) =>
        context.kind === "preset" &&
        (context.contextId === openEditContextId ||
          (normalizedTargetTitle.length > 0 &&
            context.title.trim().toLowerCase() === normalizedTargetTitle)),
    );

    if (!targetContext) {
      return;
    }

    handleEditContext(targetContext);
    lastHandledOpenEditNonceRef.current = openEditContextNonce;
    onEditContextOpened?.();
  }, [
    allContexts,
    handleEditContext,
    onEditContextOpened,
    openEditContextId,
    openEditContextTitle,
    openEditContextNonce,
  ]);

  const _handleDuplicateContext = useCallback(
    (context: ContextListItem) => {
      void handleCopyContext(context);
    },
    [handleCopyContext],
  );

  const clearSelectedContexts = useCallback(() => {
    setSelectedContexts((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        next[key] = false;
      });
      return next;
    });
  }, []);

  const _handleDisableSelectedContexts = useCallback(() => {
    setEnabledContexts((prev) => {
      const next = { ...prev };
      selectedContextItems.forEach((context) => {
        next[context.key] = false;
      });
      return next;
    });

    clearSelectedContexts();
  }, [clearSelectedContexts, selectedContextItems]);

  const _handleDuplicateSelectedContexts = useCallback(() => {
    if (selectedContextItems.length === 0) return;
    const availableSlots = Math.max(
      0,
      MAX_CONTEXT_ITEMS_PER_PROJECT - allContexts.length,
    );
    if (availableSlots <= 0) {
      setUploadError(
        tProject("context?.messages?.contextLimitReached", {
          max: MAX_CONTEXT_ITEMS_PER_PROJECT,
        }),
      );
      return;
    }

    const duplicated: PresetContextItem[] = selectedContextItems
      .slice(0, availableSlots)
      .map((context) => ({
        id: createContextId(),
        title: `${context.title} Copy`,
        description: context.description,
        dateLabel: formatFileDate(Date.now()),
        attachmentLabels: context.attachmentLabels,
      }));

    setPresetContexts((prev) => [...duplicated, ...prev]);
    clearSelectedContexts();
    if (selectedContextItems.length > availableSlots) {
      setUploadError(
        tProject("context?.messages?.contextLimitRemaining", {
          count: availableSlots,
          suffix: availableSlots > 1 ? "s" : "",
        }),
      );
    } else {
      setUploadError("");
    }
  }, [allContexts.length, clearSelectedContexts, selectedContextItems, tProject]);

  const handleDeleteSelectedContexts = useCallback(() => {
    if (selectedContextItems.length === 0) return;

    const selectedKeys = new Set(
      selectedContextItems.map((context) => context.key),
    );
    const presetIdsToDelete = new Set(
      selectedContextItems
        .filter(
          (context): context is Extract<ContextListItem, { kind: "preset" }> =>
            context.kind === "preset",
        )
        .map((context) => context.id),
    );
    const fileKeysToDelete = new Set(
      selectedContextItems
        .filter(
          (context): context is Extract<ContextListItem, { kind: "file" }> =>
            context.kind === "file",
        )
        .map((context) => context.key),
    );

    if (presetIdsToDelete.size > 0) {
      setPresetContexts((prev) =>
        prev.filter((context) => !presetIdsToDelete.has(context.id)),
      );
    }

    if (fileKeysToDelete.size > 0) {
      setUploadedFiles((prev) => {
        const remainingFiles = prev.filter(
          (file) => !fileKeysToDelete.has(`file-${fileKey(file)}`),
        );
        onChange?.({ attachments: remainingFiles });
        return remainingFiles;
      });

      setFileContextOverrides((prev) => {
        const next: Record<
          string,
          { title?: string; description?: string; attachmentLabel?: string }
        > = {};
        Object.entries(prev).forEach(([key, value]) => {
          if (!fileKeysToDelete.has(key)) {
            next[key] = value;
          }
        });
        return next;
      });
    }

    setEnabledContexts((prev) => {
      const next = { ...prev };
      selectedKeys.forEach((key) => {
        delete next[key];
      });
      return next;
    });

    setSelectedContexts((prev) => {
      const next = { ...prev };
      selectedKeys.forEach((key) => {
        delete next[key];
      });
      return next;
    });
  }, [onChange, selectedContextItems]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const files = getFilesFromDataTransfer(e.dataTransfer);
      if (files.length > 0) {
        handleFileSelection(files);
      }
    },
    [handleFileSelection],
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes("Files")) {
      e.dataTransfer.dropEffect = "copy";
    }
  }, []);

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX;
    const y = e.clientY;
    if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
      setIsDragOver(false);
    }
  }, []);

  const handleRemoveFile = useCallback(
    (index: number) => {
      const newFiles = uploadedFiles.filter((_, i) => i !== index);
      setUploadedFiles(newFiles);
      setUploadError("");
      // Attachments sync via useEffect
    },
    [uploadedFiles],
  );

  const _handleRemoveContextAttachment = useCallback(
    (context: ContextListItem, attachmentIndex: number) => {
      if (context.kind === "file") {
        handleRemoveFile(context.fileIndex);
        return;
      }
      if (context.attachmentLabels.length > 0) {
        handleRemovePresetAttachment(context.id, attachmentIndex);
      }
    },
    [handleRemoveFile, handleRemovePresetAttachment],
  );

  useEffect(() => {
    const preventFileDropDefault = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
        if (e.type === "dragover") {
          e.dataTransfer.dropEffect = "copy";
        }
      }
    };
    document.addEventListener("dragover", preventFileDropDefault, {
      capture: true,
    });
    document.addEventListener("drop", preventFileDropDefault, {
      capture: true,
    });
    return () => {
      document.removeEventListener("dragover", preventFileDropDefault, {
        capture: true,
      });
      document.removeEventListener("drop", preventFileDropDefault, {
        capture: true,
      });
    };
  }, []);

  return (
    <div
      className="project-context flex flex-col gap-4 w-full"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xlsx,.xls,.xlsm,.xlsb,.csv,.ppt,.pptx,.html,.htm,.bpmn,.txt,.md"
        className="hidden"
        onChange={handleFileInputChange}
        aria-label={tProject("context?.aria?.uploadContextFiles")}
      />

      <div className="flex items-center justify-between gap-3">
        {showCreateProjectEmptyState ? (
          <div className="text-sm font-medium text-[color:var(--color-text-primary)]">
            {tProject("context?.headers?.contexts")}
          </div>
        ) : hasAnyContexts ? (
          <>
            <div className="text-sm font-medium text-[color:var(--color-text-primary)]">
              {tProject("context?.headers?.contextsWithCount", {
                count: allContexts.length,
              })}
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <MdInfo className="w-4 h-4 text-[color:var(--color-text-tertiary)] flex-shrink-0 mt-0.5" />
            <p className="text-sm text-[color:var(--color-text-secondary)] m-0">
              {tEmpty('contexts?.noneAvailable')}
            </p>
          </div>
        )}
        {!showCreateProjectEmptyState && (
          <button
            type="button"
            onClick={handleOpenAddContextPanel}
            disabled={isAddContextPanelOpen}
            className="inline-flex items-center gap-1.5 rounded-sm bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
          >
            <span aria-hidden>+</span>
            <span>{tProject("context?.buttons?.addContext")}</span>
          </button>
        )}
      </div>

      {!isAddContextPanelOpen && hasAnyContexts && (
        <div
          className={`w-full rounded-md border bg-[var(--color-bg-white)] px-3 py-2 flex items-center gap-2 transition-colors ${
            isDragOver
              ? "border-[var(--color-border-focus)] bg-[var(--color-bg-hover-light)]"
              : "border-[var(--color-border-default)]"
          }`}
        >
          <FiSearch className="w-4 h-4 text-[color:var(--color-text-tertiary)]" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={tProject("context?.placeholders?.searchContexts")}
            className="w-full border-0 bg-transparent text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:outline-none"
          />
        </div>
      )}
      <div className="flex flex-col gap-6 w-full">
        {isAddContextPanelOpen && (
          <div className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3">
            <div className="text-sm font-semibold text-[color:var(--color-text-primary)]">
              {editingContext
                ? tProject("context?.labels?.editContext")
                : tProject("context?.labels?.addNewContexts")}
            </div>

            <div className="mt-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[color:var(--color-text-secondary)]">
                  {tProject("context?.labels?.contextName")}
                </label>
                <input
                  type="text"
                  value={newContextName}
                  onChange={(e) => setNewContextName(e.target.value)}
                  placeholder={tProject("context?.placeholders?.contextName")}
                  className="w-full h-9 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs text-[color:var(--color-text-secondary)]">
                  {tProject("context?.labels?.description")}
                </label>
                <textarea
                  value={newContextDescription}
                  onChange={(e) => setNewContextDescription(e.target.value)}
                  placeholder={tProject("context?.placeholders?.description")}
                  rows={3}
                  className="w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 py-2 text-sm text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] resize-none focus:outline-none focus:ring-1 focus:ring-[var(--color-border-focus)]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs text-[color:var(--color-text-secondary)]">
                  {tProject("context?.labels?.document")}
                </label>
                <input
                  ref={addContextFileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xlsx,.xls,.xlsm,.xlsb,.csv,.ppt,.pptx,.html,.htm,.bpmn,.txt,.md"
                  className="hidden"
                  onChange={handleNewContextFileInputChange}
                  aria-label={tProject("context?.aria?.uploadContextDocument")}
                />

                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleNewContextBrowseClick}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleNewContextBrowseClick();
                    }
                  }}
                  onDrop={handleNewContextFileDrop}
                  onDragOver={handleNewContextFileDragOver}
                  onDragEnter={handleNewContextFileDragEnter}
                  onDragLeave={handleNewContextFileDragLeave}
                  className={`w-full rounded-md border border-dashed px-4 py-3 text-center text-sm cursor-pointer transition-colors ${
                    isNewContextFileDragOver
                      ? "border-[var(--color-border-focus)] bg-[var(--color-bg-hover-light)] text-[color:var(--color-text-primary)]"
                      : "border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-[color:var(--color-text-secondary)]"
                  }`}
                  aria-label={tProject("context?.aria?.dragDropOrBrowseFile")}
                >
                  <Typography variant="body-sm" as="span">
                    {tProject("context?.labels?.dragAndDrop")} /{" "}
                  </Typography>
                  <Typography
                    variant="body-sm"
                    as="span"
                    className="font-semibold"
                  >
                    {tProject("context?.buttons?.browse")}
                  </Typography>
                </div>

                {editingContext &&
                  editingContext.attachmentLabels.length > 0 &&
                  newContextFiles.length === 0 && (
                    <div className="mt-2">
                      <p className="text-xs text-[color:var(--color-text-secondary)] mb-1.5">
                        {tProject("context?.labels?.currentFiles")}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {editingContext.attachmentLabels.map((label, idx) => (
                          <div
                            key={idx}
                            className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                          >
                            <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
                            <AppTooltip content={label} multiline>
                              <Typography variant="body-sm" as="span">
                                {label}
                              </Typography>
                            </AppTooltip>
                            {(() => {
                              const att =
                                editingContext.kind === "preset"
                                  ? (editingContext.existingAttachments ?? [])[idx]
                                  : undefined;
                              if (!att?.objectPath || !editingContext.contextId)
                                return null;
                              return (
                                <AppTooltip content={tTooltip('project?.downloadFile')}>
                                  <IconButton
                                    icon={MdDownload}
                                    aria-label={tProject("context?.aria?.downloadDocument",
                                      { label },
                                    )}
                                    size="xs"
                                    variant="minimal"
                                    shape="rounded"
                                    className="text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleDownloadAttachment(
                                        att.objectPath!,
                                        att.filename,
                                        editingContext.contextId!,
                                      );
                                    }}
                                  />
                                </AppTooltip>
                              );
                            })()}
                            <IconButton
                              icon={MdClose}
                              aria-label={tProject("context?.aria?.removeDocument", {
                                label,
                              })}
                              size="xs"
                              variant="minimal"
                              shape="rounded"
                              className="ml-1 text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (editingContext.kind === "preset") {
                                  handleRemovePresetAttachment(
                                    editingContext.id,
                                    idx,
                                  );
                                  return;
                                }
                                if (editingContext.kind === "file") {
                                  handleRemoveFile(editingContext.fileIndex);
                                  setIsAddContextPanelOpen(false);
                                  resetAddContextForm();
                                }
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {newContextFiles.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {newContextFiles.map((file, index) => (
                      <div
                        key={fileKey(file)}
                        className="inline-flex w-fit items-center gap-2 rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                      >
                        <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
                        <AppTooltip
                          content={`${file.name} (${formatFileSize(file.size)})`}
                          multiline
                        >
                          <Typography variant="body-sm" as="span">
                            {`${file.name} (${formatFileSize(file.size)})`}
                          </Typography>
                        </AppTooltip>
                        <IconButton
                          icon={MdClose}
                          aria-label={tProject("context?.aria?.removeSelectedDocument")}
                          size="xs"
                          variant="minimal"
                          shape="rounded"
                          className="ml-1 text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNewContextFiles((prev) =>
                              prev.filter((_, idx) => idx !== index),
                            );
                          }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCancelAddContext}
                className="h-8 px-3 text-sm text-[color:var(--color-text-primary)] hover:bg-[var(--color-bg-muted)] rounded-md transition-colors"
              >
                {tProject("context?.buttons?.cancel")}
              </button>
              <button
                type="button"
                onClick={handleSubmitAddContext}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 text-sm font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] transition-colors"
              >
                <MdCheck className="h-4 w-4" />
                <span>
                  {editingContext
                    ? tProject("context?.buttons?.update")
                    : tProject("context?.buttons?.submit")}
                </span>
              </button>
            </div>

            {addContextError && (
              <p className="mt-2 text-xs text-[color:var(--color-danger)]">
                {addContextError}
              </p>
            )}
          </div>
        )}

        {!isAddContextPanelOpen && hasVisibleContexts && (
          <div className="flex flex-col gap-3">
            {visibleContexts.map((context) => {
              const key = context.key;
              const enabled = enabledContexts[key] ?? true;
              const selected = selectedContexts[key] ?? false;
              const isDisabled = !enabled;

              return (
                <div
                  key={key}
                  className={`w-full rounded-lg border border-[var(--color-border-default)] px-4 py-3 ${
                    isDisabled
                      ? "bg-[var(--color-bg-muted)]"
                      : "bg-[var(--color-bg-white)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => handleSelectContext(key, selected)}
                        className="mt-1 h-4 w-4 rounded border-[var(--color-border-default)]"
                        aria-label={tProject("context?.aria?.selectContext", {
                          title: context.title,
                        })}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <Typography
                            variant="body-md"
                            as="span"
                            className="font-semibold truncate text-text-primary"
                          >
                            {context.title}
                          </Typography>
                          <span className="text-xs text-text-tertiary whitespace-nowrap rounded-full border border-border-default bg-bg-muted px-2">
                            {context.dateLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[color:var(--color-text-secondary)] mt-0.5">
                          {context.description}
                        </p>

                        {context.attachmentLabels.length > 0 && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            {context.attachmentLabels.map(
                              (attachmentLabel, attachmentIndex) => (
                                <div
                                  key={`${key}-attachment-${attachmentIndex}`}
                                  className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                                >
                                  <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
                                  <AppTooltip
                                    content={attachmentLabel}
                                    multiline
                                  >
                                    <Typography variant="body-sm" as="span">
                                      {attachmentLabel}
                                    </Typography>
                                  </AppTooltip>
                                </div>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={tProject("context?.aria?.toggleContext", {
                          title: context.title,
                        })}
                        disabled
                        className="relative inline-flex h-[10px] w-[26px] items-center rounded-full bg-[var(--color-border-default)] transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] opacity-50 cursor-not-allowed"
                      >
                        <span
                          className={`inline-block h-[12px] w-[12px] rounded-full bg-[var(--color-text-secondary)] shadow-[0_0_0_1px_var(--color-border-default)] transition-transform duration-150 ${
                            enabled ? "translate-x-[14px]" : "translate-x-0"
                          }`}
                        />
                      </button>
                      <span
                        className="h-5 w-px bg-[var(--color-border-default)]"
                        aria-hidden
                      />
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleEditContext(context)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                        aria-label={tProject("context?.aria?.editContext", {
                          title: context.title,
                        })}
                      >
                        <FiEdit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-[color:var(--color-text-secondary)] opacity-50 cursor-not-allowed"
                        aria-label={tProject("context?.aria?.copyContext", {
                          title: context.title,
                        })}
                      >
                        <FiCopy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!isAddContextPanelOpen && !hasVisibleContexts && hasAnyContexts && (
          <div className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-6 text-center text-sm text-[color:var(--color-text-secondary)]">
            {tEmpty('contexts?.noMatchSearch')}
          </div>
        )}

        {showCreateProjectEmptyState && (
          <div className="flex min-h-[360px] w-full items-center justify-center px-6 py-12">
            <div className="flex flex-col items-center text-center">
              <FiAlertOctagon className="mb-3 h-11 w-11 text-[color:var(--color-text-secondary)]" />
              <p className="m-0 text-sm font-semibold leading-5 text-[color:var(--color-text-primary)]">
                {tEmpty('contexts?.notFound')}
              </p>
              <button
                type="button"
                onClick={handleOpenAddContextPanel}
                className="mt-4 inline-flex items-center gap-1.5 rounded-sm bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] transition-colors"
              >
                <span aria-hidden>+</span>
                <span>{tEmpty('contexts?.addContext')}</span>
              </button>
            </div>
          </div>
        )}

        {!showCreateProjectEmptyState &&
          !isAddContextPanelOpen &&
          !hasAnyContexts && (
            <div
              role="button"
              tabIndex={0}
              onClick={handleBrowseClick}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleBrowseClick();
                }
              }}
              className={`w-full rounded-lg border px-4 py-8 text-center text-sm transition-colors cursor-pointer ${
                isDragOver
                  ? "border-[var(--color-border-focus)] bg-[var(--color-bg-hover-light)] text-[color:var(--color-text-primary)]"
                  : "border-[var(--color-border-default)] text-[color:var(--color-text-secondary)] bg-[var(--color-bg-white)]"
              }`}
              aria-label={tProject("context?.aria?.dragDropOrBrowseFile")}
            >
              {tEmpty('contexts?.uploadHint')}
            </div>
          )}

        {showBulkActionsPopup && (
          <div className="sticky bottom-2 z-20 flex w-full justify-center">
            <div className="inline-flex items-center rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-2 py-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.12)]">
              <button
                type="button"
                disabled
                className="px-2 py-0.5 text-sm text-[color:var(--color-text-secondary)] opacity-40 cursor-not-allowed"
              >
                {tProject("context?.buttons?.disable")}
              </button>
              <span
                className="mx-1 h-4 w-px bg-[var(--color-border-default)]"
                aria-hidden
              />
              <button
                type="button"
                disabled
                className="px-2 py-0.5 text-sm text-[color:var(--color-text-secondary)] opacity-40 cursor-not-allowed"
              >
                {tProject("context?.buttons?.duplicate")}
              </button>
              <span
                className="mx-1 h-4 w-px bg-[var(--color-border-default)]"
                aria-hidden
              />
              <button
                type="button"
                onClick={handleDeleteSelectedContexts}
                className="px-2 py-0.5 text-sm text-[color:var(--color-text-primary)] hover:text-[color:var(--color-danger)]"
              >
                {tProject("context?.buttons?.delete")}
              </button>
            </div>
          </div>
        )}

        {uploadError && (
          <span className="text-xs text-[color:var(--color-danger)] mt-1">
            {uploadError}
          </span>
        )}
      </div>
    </div>
  );
};

export default ProjectContext;
