import type { FC } from "react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FiArrowRight,
  FiBookmark,
  FiCopy,
  FiEdit2,
  FiMessageSquare,
  FiMoreVertical,
} from "react-icons/fi";
import { RiAttachment2 } from "react-icons/ri";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import type {
  GetProjectResponse,
  GetProjectTeamMember,
  ProjectChatSessionInfo,
} from "../../api/session-api";
import {
  useGetArchivedProjectDetail,
  useGetProject,
} from "../../api/session-api";
import arrowNarrowRightIcon from "../../icons/arrow-narrow-right.svg";
import closeIcon from "../../icons/x.svg";
import { ROUTE_PATHS } from "../../router/paths";
import { getDateLocale } from "../../i18n/dateLocale";
import { useEntitySyncStore } from "../../stores/useEntitySyncStore";
import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import ProjectActivityLog from "./ProjectActivityLog";
import { formatDateLabel } from "@/utils/formatDates";

type TabId =
  | "chat-sessions"
  | "general"
  | "context"
  | "team-members"
  | "properties"
  | "activity-log";

interface TabDef {
  id: TabId;
  label: string;
  disabled?: boolean;
}

const DEFAULT_HEIGHT_PX = 400;
const MIN_HEIGHT_PX = 70;
const MAX_HEIGHT_RATIO = 0.75;
const FALLBACK_VIEWPORT_HEIGHT_PX = 900;
const getMaxHeightPx = (): number =>
  Math.round(
    (typeof window !== "undefined"
      ? window.innerHeight
      : FALLBACK_VIEWPORT_HEIGHT_PX) * MAX_HEIGHT_RATIO,
  );
const KEYBOARD_STEP_PX = 10;

interface ProjectDetailsViewProps {
  className?: string;
  projectId?: string;
  onClose?: () => void;
  onEdit?: (tabId: TabId) => void;
  isReadOnly?: boolean;
}

function formatDateOnly(
  value: string | null | undefined,
  locale: string,
  notSpecified: string,
): string {
  if (!value) return notSpecified;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return notSpecified;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatChatSessionDate(
  value: string | null | undefined,
  locale: string,
  emptyValue: string,
): string {
  if (!value) return emptyValue;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return emptyValue;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "2-digit",
  }).format(date);
}

function formatLastAccessed(
  value: string | null | undefined,
  locale: string,
  emptyValue: string,
): string {
  if (!value) return emptyValue;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return emptyValue;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getChatSessionDisplayTitle(
  title: string | null | undefined,
  fallback: string,
): string {
  const trimmed = title?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : fallback;
}

function toDisplayValue(
  value: string | null | undefined,
  notSpecified: string,
): string {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : notSpecified;
}

function formatCollectionField(value: unknown, notSpecified: string): string {
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const candidate = item as Record<string, unknown>;
          if (typeof candidate.value === "string")
            return candidate.value.trim();
          if (typeof candidate.name === "string") return candidate.name.trim();
          if (typeof candidate.label === "string")
            return candidate.label.trim();
        }
        return "";
      })
      .filter((item) => item.length > 0);

    return parts.length > 0 ? parts.join(", ") : notSpecified;
  }

  if (typeof value === "string") {
    return toDisplayValue(value, notSpecified);
  }

  return notSpecified;
}

function resolveProjectType(project: GetProjectResponse): string {
  const projectWithAliases = project as GetProjectResponse & {
    projectType?: string | null;
  };
  return (project.project_type ?? projectWithAliases.projectType ?? "").trim();
}

function isItsmType(project: GetProjectResponse): boolean {
  return resolveProjectType(project).toUpperCase() === "ITSM";
}

function resolveItsmField(
  project: GetProjectResponse,
  key: "github_url" | "github_branch" | "github_token",
  notSpecified: string,
): string {
  return toDisplayValue(project.external_config?.itsm?.[key] ?? null, notSpecified);
}

function normalizeTeamMembers(input: unknown): GetProjectTeamMember[] {
  if (!Array.isArray(input)) return [];

  const normalized: Array<GetProjectTeamMember | null> = input.map(
    (member): GetProjectTeamMember | null => {
      if (!member || typeof member !== "object") return null;
      const candidate = member as Record<string, unknown>;
      const id = typeof candidate.id === "string" ? candidate.id : "";
      const firstName =
        typeof candidate.first_name === "string" ? candidate.first_name : "";
      const lastName =
        typeof candidate.last_name === "string" ? candidate.last_name : "";
      const role = typeof candidate.role === "string" ? candidate.role : null;

      if (!id && !firstName && !lastName && !role) return null;

      return {
        id,
        first_name: firstName,
        last_name: lastName,
        role,
      };
    },
  );

  return normalized.filter(
    (member): member is GetProjectTeamMember => member !== null,
  );
}

function teamMemberName(
  member: GetProjectTeamMember,
  unknownMember: string,
): string {
  const name = `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim();
  return name.length > 0 ? name : unknownMember;
}

interface ContextViewItem {
  id: string;
  contextId: string;
  title: string;
  description: string;
  dateLabel: string;
  attachmentLabels: string[];
  status: string;
}

function formatAttachmentSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10}MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)}KB`;
  }
  return `${bytes}B`;
}

function formatContextDate(
  value: unknown,
  locale: string,
  emptyValue: string,
): string {
  if (typeof value !== "string") return emptyValue;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return emptyValue;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "2-digit",
  }).format(date);
}

function toContextAttachmentLabel(entry: unknown): string {
  if (typeof entry === "string") return entry.trim();
  if (!entry || typeof entry !== "object") return "";

  const candidate = entry as Record<string, unknown>;
  const filenameRaw =
    candidate.canvas_filename ??
    candidate.filename ??
    candidate.name ??
    candidate.file_name;
  const filename = typeof filenameRaw === "string" ? filenameRaw.trim() : "";
  if (!filename) return "";

  const sizeRaw = candidate.file_size ?? candidate.size;
  if (typeof sizeRaw === "number" && Number.isFinite(sizeRaw) && sizeRaw > 0) {
    return `${filename} (${formatAttachmentSize(sizeRaw)})`;
  }
  return filename;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeContextDescriptionText(value: string): string {
  return value.replace(/\*\*/g, "").replace(/\s{2,}/g, " ").trim();
}

function normalizeProjectContextItems(
  project: GetProjectResponse | null,
  locale: string,
  emptyValue: string,
  contextFallbackName: (index: number) => string,
): ContextViewItem[] {
  if (!project?.context) return [];

  const rawContext: unknown[] = Array.isArray(project.context)
    ? project.context
    : [project.context];
  return rawContext
    .map((entry, index): ContextViewItem | null => {
      if (!isRecord(entry)) return null;

      const contextObj = entry;
      const contextIdRaw =
        contextObj.context_id ?? contextObj.contextId ?? contextObj.id ?? index;
      const titleRaw =
        contextObj.context_title ??
        contextObj.title ??
        contextObj.name ??
        contextObj.contextTitle;
      const descRaw =
        contextObj.context_description ??
        contextObj.description ??
        contextObj.desc ??
        contextObj.contextDescription;
      const dateRaw =
        contextObj.updated_at ??
        contextObj.updatedAt ??
        contextObj.created_at ??
        contextObj.createdAt;

      const attachmentLabels = Array.isArray(contextObj.attachments)
        ? contextObj.attachments
            .map(toContextAttachmentLabel)
            .filter((label) => label.length > 0)
        : [];

      return {
        id: `context-${String(contextIdRaw)}`,
        contextId: String(contextIdRaw),
        title:
          typeof titleRaw === "string" && titleRaw.trim().length > 0
            ? titleRaw.trim()
            : contextFallbackName(index + 1),
        description:
          typeof descRaw === "string" ? normalizeContextDescriptionText(descRaw.trim()) : "",
        dateLabel: formatContextDate(dateRaw, locale, emptyValue),
        attachmentLabels,
        status:
          typeof contextObj.status === 'string' && contextObj.status.trim().length > 0
            ? contextObj.status.trim().toLowerCase()
            : 'active',
      };
    })
    .filter((item): item is ContextViewItem => item !== null);
}

interface DetailFieldProps {
  label: string;
  value: string;
  className?: string;
}

const DetailField: FC<DetailFieldProps> = ({
  label,
  value,
  className = "",
}) => {
  return (
    <div className={className}>
      <p className="mb-2 text-xs text-[color:var(--color-text-secondary)]">
        {label}
      </p>
      <p className="break-words text-sm leading-6 text-[color:var(--color-text-primary)]">
        {value}
      </p>
    </div>
  );
};

const ProjectDetailsView: FC<ProjectDetailsViewProps> = ({
  className = "",
  projectId,
  onClose,
  onEdit,
  isReadOnly = false,
}) => {
  const { t: tProject, i18n } = useTranslation("project");
  const { t: tCommon } = useTranslation("common");
  const dateLocale = getDateLocale(i18n.language);
  const notSpecified = tProject("detail?.values?.notSpecified");
  const emptyValue = tCommon("emptyValue");
  const unknownMember = tProject("detail?.values?.unknownMember");
  const chatTitleFallback = tProject("detail?.messages?.chatTitleUntitled");

  const tabs = useMemo<TabDef[]>(
    () => [
      { id: "chat-sessions", label: tProject("detail?.labels?.chatSessions") },
      { id: "general", label: tProject("detail?.labels?.general") },
      { id: "context", label: tProject("detail?.labels?.context") },
      { id: "team-members", label: tProject("detail?.labels?.teamMembers") },
      {
        id: "properties",
        label: tProject("detail?.labels?.policies"),
        disabled: true,
      },
      { id: "activity-log", label: tProject("detail?.labels?.activityLog") },
    ],
    [tProject],
  );

  const [activeTab, setActiveTab] = useState<TabId>("chat-sessions");
  const [heightPx, setHeightPx] = useState(() =>
    Math.min(DEFAULT_HEIGHT_PX, getMaxHeightPx()),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState<GetProjectResponse | null>(null);
  const dragStartRef = useRef<{ y: number; height: number } | null>(null);

  const getProject = useGetProject();
  const getArchivedProjectDetail = useGetArchivedProjectDetail();
  const navigate = useNavigate();
  const lastProjectUpdate = useEntitySyncStore((s) => s.lastProjectUpdate);
  // The backend embeds the caller's role + capability flags on the project
  // response (see ProjectEntityResponse.permissions in the BFF).  We use
  // `can_edit` to *disable* — not hide — write affordances so non-editors
  // still see the action exists, just visibly inactive.
  const canEdit = project?.permissions?.capabilities?.can_edit ?? false;

  // Shared cancellation ref so both the initial load and event-triggered reloads
  // can be aborted when the component unmounts or projectId changes.
  const loadCancelledRef = useRef(false);

  const loadProjectDetails = useCallback(
    async (isCancelledRef: { current: boolean }) => {
      if (!projectId) {
        setProject(null);
        setIsLoading(false);
        setError(tProject("detail?.messages?.noProjectLinked"));
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const loader = isReadOnly ? getArchivedProjectDetail : getProject;
        const response = await loader(projectId);
        if (isCancelledRef.current) return;
        setProject(response);
      } catch (err) {
        if (isCancelledRef.current) return;
        setError(
          err instanceof Error
            ? err.message
            : tProject("detail?.messages?.loadProjectDetailsFailed"),
        );
        setProject(null);
      } finally {
        if (!isCancelledRef.current) setIsLoading(false);
      }
    },
    [getArchivedProjectDetail, getProject, isReadOnly, projectId, tProject],
  );

  useEffect(() => {
    loadCancelledRef.current = false;
    void loadProjectDetails(loadCancelledRef);
    return () => {
      loadCancelledRef.current = true;
    };
  }, [loadProjectDetails]);

  useEffect(() => {
    const handleProjectSaved = (event: Event) => {
      const customEvent = event as CustomEvent<{ projectId?: string }>;
      const savedProjectId = customEvent.detail?.projectId;
      if (!savedProjectId || !projectId || savedProjectId !== projectId) return;
      // Create a fresh cancellation ref for this on-demand reload.
      const cancelRef = { current: false };
      void loadProjectDetails(cancelRef);
    };

    window.addEventListener(
      "project-saved",
      handleProjectSaved as EventListener,
    );
    return () => {
      window.removeEventListener(
        "project-saved",
        handleProjectSaved as EventListener,
      );
    };
  }, [projectId, loadProjectDetails]);

  useEffect(() => {
    if (
      !lastProjectUpdate ||
      !projectId ||
      lastProjectUpdate.projectId !== projectId
    )
      return;
    if (lastProjectUpdate.kind !== "renamed") return;
    setProject((prev) =>
      prev ? { ...prev, project_name: lastProjectUpdate.project_name } : prev,
    );
  }, [projectId, lastProjectUpdate]);

  const teamMembers = useMemo(
    () => normalizeTeamMembers(project?.team_members),
    [project],
  );
  const contextItems = useMemo(
    () =>
      normalizeProjectContextItems(
        project,
        dateLocale,
        emptyValue,
        (index) =>
          tProject("detail?.messages?.contextFallbackName", { index }),
      ),
    [project, dateLocale, emptyValue, tProject],
  );
  const chatSessions = useMemo<ProjectChatSessionInfo[]>(
    () => project?.chat_sessions ?? [],
    [project],
  );

  const handleOpenChat = useCallback(
    (chatId: string) => {
      if (!projectId) return;

      useCanvasSessionStore.getState().setChatId(chatId);

      navigate(ROUTE_PATHS.PLAYGROUND, {
        state: {
          sessionId: chatId,
          projectId,
          project_id: projectId,
          chatInitiator: "project-detail",
          isReadOnly,
        },
      });
    },
    [navigate, projectId],
  );

  const handleDragStart = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      dragStartRef.current = { y: e.clientY, height: heightPx };
    },
    [heightPx],
  );

  const handlePointerMove = useCallback((e: PointerEvent) => {
    const start = dragStartRef.current;
    if (start === null) return;

    const deltaY = start.y - e.clientY;
    const maxHeightPx = getMaxHeightPx();
    const next = Math.min(
      maxHeightPx,
      Math.max(MIN_HEIGHT_PX, start.height + deltaY),
    );
    setHeightPx(next);
  }, []);

  const handlePointerUp = useCallback(() => {
    dragStartRef.current = null;
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    const maxHeightPx = getMaxHeightPx();
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHeightPx((h) => Math.min(maxHeightPx, h + KEYBOARD_STEP_PX));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHeightPx((h) => Math.max(MIN_HEIGHT_PX, h - KEYBOARD_STEP_PX));
    }
  }, []);

  useEffect(() => {
    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", handlePointerUp);
    document.addEventListener("pointercancel", handlePointerUp);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", handlePointerUp);
      document.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [handlePointerMove, handlePointerUp]);

  const renderLoading = () => (
    <div className="flex min-h-[140px] h-full items-center justify-center text-sm text-[color:var(--color-text-secondary)]">
      {tProject("detail?.messages?.loadingProjectDetails")}
    </div>
  );

  const renderError = () => (
    <div className="flex min-h-[140px] h-full items-center justify-center text-sm text-[color:var(--color-danger)]">
      {error}
    </div>
  );

  const renderEmpty = () => (
    <div className="flex min-h-[140px] h-full items-center justify-center text-sm text-[color:var(--color-text-secondary)]">
      {tProject("detail?.messages?.noProjectMetadata")}
    </div>
  );

  const renderGeneralTab = () => {
    if (!project) return renderEmpty();

    const showItsm = isItsmType(project);
    const githubRepoLink = resolveItsmField(
      project,
      "github_url",
      notSpecified,
    );
    const branchName = resolveItsmField(project, "github_branch", notSpecified);
    const patToken = project.external_config?.itsm?.has_github_token
      ? tProject("detail?.values?.maskedToken")
      : notSpecified;

    return (
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
        <DetailField
          label={tProject("detail?.labels?.projectName")}
          value={toDisplayValue(project.project_name, notSpecified)}
          className="md:col-span-2"
        />
        <DetailField
          label={tProject("detail?.labels?.client")}
          value={toDisplayValue(project.client, notSpecified)}
        />
        <DetailField
          label={tProject("detail?.labels?.industry")}
          value={formatCollectionField(project.industry, notSpecified)}
        />
        {showItsm && (
          <>
            <DetailField
              label={tProject("detail?.labels?.githubRepositoryLink")}
              value={githubRepoLink}
            />
            <DetailField
              label={tProject("detail?.labels?.branchName")}
              value={branchName}
            />
            <DetailField
              label={tProject("detail?.labels?.patToken")}
              value={patToken}
            />
          </>
        )}
        <DetailField
          label={tProject("detail?.labels?.description")}
          value={toDisplayValue(project.description, notSpecified)}
          className="md:col-span-2"
        />
        <DetailField
          label={tProject("detail?.labels?.startDate")}
          value={formatDateOnly(
            project.project_start_date,
            dateLocale,
            notSpecified,
          )}
        />
        <DetailField
          label={tProject("detail?.labels?.endDate")}
          value={formatDateOnly(
            project.project_end_date,
            dateLocale,
            notSpecified,
          )}
        />
      </div>
    );
  };

  const renderChatSessionsTab = () => {
    if (isLoading) return renderLoading();
    if (error) return renderError();
    if (!project) return renderEmpty();

    if (chatSessions.length === 0) {
      return (
        <div className="flex min-h-[140px] h-full items-center justify-center text-sm text-[color:var(--color-text-secondary)]">
          {tProject("detail?.messages?.noChatSessionsLinked")}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {chatSessions.map((session) => (
          <div
            key={session.chat_id}
            className="flex items-center justify-between rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 inline-flex h-5 w-5 items-center justify-center text-[color:var(--color-text-secondary)]">
                <FiMessageSquare className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[16px] font-medium text-[color:var(--color-text-primary)]">
                    {getChatSessionDisplayTitle(session.title, chatTitleFallback)}
                  </p>
                  <span className="rounded-full bg-[var(--color-bg-muted)] px-2 py-0.5 text-[10px] text-[color:var(--color-text-secondary)]">
                    {formatChatSessionDate(
                      session.last_accessed,
                      dateLocale,
                      emptyValue,
                    )}
                  </span>
                </div>
                <p className="mt-1 text-sm text-[color:var(--color-text-secondary)]">
                  {tProject("detail?.labels?.lastAccessedSuffix")}{" "}
                  {formatLastAccessed(
                    session.last_accessed,
                    dateLocale,
                    emptyValue,
                  )}
                </p>
              </div>
            </div>
            <div className="ml-3 flex items-center gap-2">
              {!isReadOnly && (
                <>
                  <button
                    type="button"
                    aria-label={tProject("detail?.aria?.bookmarkSession")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border-default)] text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)]"
                  >
                    <FiBookmark className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={tProject("detail?.aria?.sessionMenu")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border-default)] text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)]"
                  >
                    <FiMoreVertical className="h-4 w-4" aria-hidden />
                  </button>
                </>
              )}

              <button
                type="button"
                aria-label={tProject("detail?.aria?.openSession")}
                onClick={() => handleOpenChat(session.chat_id)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-[#42b7bd] to-[#d5a93a] text-[var(--color-white)]"
              >
                <FiArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderContextTab = () => {
    if (!project) return renderEmpty();

    const handleAddContextClick = () => {
      if (!onEdit) return;
      const pendingDetail = { projectId, openAddPanel: true };
      (window as Window & { __pendingProjectContextAction?: unknown }).__pendingProjectContextAction =
        pendingDetail;
      onEdit("context");
      if (projectId) {
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('project-open-context-tab', {
              detail: pendingDetail,
            }),
          );
        }, 0);
      }
    };

    const handleOpenContextEditTab = (context: ContextViewItem) => {
      if (!onEdit) return;
      const pendingDetail = {
        projectId,
        openEditPanel: true,
        contextId: context.contextId,
        contextTitle: context.title,
      };
      (window as Window & { __pendingProjectContextAction?: unknown }).__pendingProjectContextAction =
        pendingDetail;
      onEdit("context");
      if (projectId) {
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent('project-open-context-tab', {
              detail: pendingDetail,
            }),
          );
        }, 0);
      }
    };

    const _handleCopyContext = async (context: ContextViewItem) => {
      const copyPayload = [
        context.title,
        context.description,
        context.attachmentLabels.join(', '),
      ]
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .join('\n');

      if (!copyPayload) return;
      try {
        await navigator.clipboard.writeText(copyPayload);
      } catch {
        // Intentionally no-op: clipboard may be unavailable in restricted browser contexts.
      }
    };

    if (contextItems.length === 0) {
      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-[color:var(--color-text-primary)]">
              {tProject("context?.headers?.contextsWithCount", { count: 0 })}
            </div>
            {onEdit && (
              <button
                type="button"
                onClick={handleAddContextClick}
                className="inline-flex items-center gap-1.5 rounded-sm bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] transition-colors"
              >
                <span aria-hidden>+</span>
                <span>{tProject("context?.buttons?.addContext")}</span>
              </button>
            )}
          </div>
          <div className="flex min-h-[140px] h-full items-center justify-center text-sm text-[color:var(--color-text-secondary)]">
            {tProject("detail?.messages?.noContextsAvailable")}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-medium text-[color:var(--color-text-primary)]">
            {tProject("context?.headers?.contextsWithCount", {
              count: contextItems.length,
            })}
          </div>
          {onEdit && (
            <button
              type="button"
              onClick={handleAddContextClick}
              className="inline-flex items-center gap-1.5 rounded-sm bg-[var(--color-primary)] px-3 py-2 text-xs font-medium text-[color:var(--color-white)] hover:bg-[var(--color-primary-hover)] transition-colors"
            >
              <span aria-hidden>+</span>
              <span>{tProject("context?.buttons?.addContext")}</span>
            </button>
          )}
        </div>
        {contextItems.map((context) => (
          <div
            key={context.id}
            className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="truncate text-sm font-semibold text-[color:var(--color-text-primary)]">
                    {context.title}
                  </p>
                  <span className="whitespace-nowrap rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2 text-xs text-[color:var(--color-text-tertiary)]">
                    {context.dateLabel}
                  </span>
                </div>
                {context.description.length > 0 && (
                  <p className="mt-0.5 max-w-full truncate text-xs text-[color:var(--color-text-secondary)]">
                    {context.description}
                  </p>
                )}
                {context.attachmentLabels.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {context.attachmentLabels.map((label, index) => (
                      <div
                        key={`${context.id}-attachment-${index}`}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                      >
                        <RiAttachment2 className="h-3.5 w-3.5 flex-shrink-0 text-[color:var(--color-text-secondary)]" />
                        <span className="text-xs text-[color:var(--color-text-primary)]">
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={context.status !== 'inactive'}
                  aria-label={tProject("context?.aria?.toggleContext", {
                    title: context.title,
                  })}
                  disabled
                  className="relative inline-flex h-[10px] w-[26px] items-center rounded-full bg-[var(--color-border-default)] transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span
                    className={`inline-block h-[12px] w-[12px] rounded-full bg-[var(--color-text-secondary)] shadow-[0_0_0_1px_var(--color-border-default)] transition-transform duration-150 ${
                      context.status !== 'inactive' ? 'translate-x-[14px]' : 'translate-x-0'
                    }`}
                  />
                </button>
                <span className="h-5 w-px bg-[var(--color-border-default)]" aria-hidden />
                <button
                  type="button"
                  onClick={() => handleOpenContextEditTab(context)}
                  disabled={!onEdit}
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
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-[color:var(--color-text-secondary)] opacity-40 cursor-not-allowed"
                  aria-label={tProject("context?.aria?.copyContext", {
                    title: context.title,
                  })}
                >
                  <FiCopy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderTeamMembersTab = () => {
    if (!project) return renderEmpty();

    if (teamMembers.length === 0) {
      return (
        <p className="text-sm text-[color:var(--color-text-secondary)]">
          {tProject("detail?.messages?.noTeamMembers")}
        </p>
      );
    }

    return (
      <div className="space-y-2">
        {teamMembers.map((member) => {
          const name = teamMemberName(member, unknownMember);
          const role = toDisplayValue(member.role, notSpecified);
          return (
            <div
              key={`${member.id}-${name}`}
              className="grid grid-cols-1 gap-2 rounded-md border border-[var(--color-border-default)] px-3 py-2 text-sm md:grid-cols-2"
            >
              <div className="text-[color:var(--color-text-primary)]">
                {name}
              </div>
              <div className="text-[color:var(--color-text-secondary)]">
                {role}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderPropertiesTab = () => {
    if (!project) return renderEmpty();

    return (
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <DetailField
          label={tProject("detail?.labels?.models")}
          value={formatCollectionField(project.models, notSpecified)}
        />
        <DetailField
          label={tProject("detail?.labels?.agentSelectionPolicy")}
          value={toDisplayValue(project.agent_selection_policy, notSpecified)}
        />
      </div>
    );
  };

  const renderActivityLogTab = () => {
    if (!project) return renderEmpty();

    return (
      <ProjectActivityLog
        projectId={project.project_id}
        showTitle={true}
        isReadOnly={isReadOnly}
        projectName={project.project_name}
      />
      // <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      //   <DetailField label="Status" value={toDisplayValue(project.status)} />
      //   <DetailField
      //     label="Current version"
      //     value={String(project.current_version ?? 'Not specified')}
      //   />
      //   <DetailField label="Project ID" value={toDisplayValue(project.project_id)} />
      //   <DetailField label="Journey ID" value={toDisplayValue(project.journey_id)} />
      //   <DetailField label="Tenant ID" value={toDisplayValue(project.tenant_id)} />
      //   <DetailField label="Created on" value={formatDateTime(project.created_at)} />
      //   <DetailField label="Updated on" value={formatDateTime(project.updated_at)} />
      //   <DetailField label="Deleted on" value={formatDateTime(project.deleted_at)} />
      // </div>
    );
  };

  const renderTabContent = () => {
    if (activeTab === "chat-sessions") return renderChatSessionsTab();

    if (isLoading) return renderLoading();
    if (error) return renderError();

    if (activeTab === "general") return renderGeneralTab();
    if (activeTab === "context") return renderContextTab();
    if (activeTab === "team-members") return renderTeamMembersTab();
    if (activeTab === "properties") return renderPropertiesTab();
    return renderActivityLogTab();
  };

  return (
    <div
      className={`bg-[var(--color-bg-white)] border-x border-b border-[var(--color-border-default)] flex flex-col relative ${className}`}
      style={{
        height: `${heightPx}px`,
        maxHeight: "75vh",
      }}
    >
      <div
        className="border-t-1 border-t-[var(--color-primary)] cursor-n-resize hover:border-t-opacity-80 transition-all shrink-0"
        style={{ height: "1px" }}
        onPointerDown={handleDragStart}
        onKeyDown={handleKeyDown}
        role="separator"
        aria-label={tProject("detail?.aria?.resizePanel")}
        tabIndex={0}
      />

      <div className="flex items-center justify-between rounded-t-md border-b border-[var(--color-border-default)] border-t-2 border-t-[var(--color-primary)] bg-bg-default px-4 py-3 shrink-0">
        <div className="flex flex-col gap-1 text-base font-medium leading-4 text-[color:var(--color-text-primary)] font-['Graphik']">
          <span className="flex gap-2 text-[16px]">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
            >
              <path
                d="M16.6665 16.6667C17.1085 16.6667 17.5325 16.4911 17.845 16.1785C18.1576 15.866 18.3332 15.442 18.3332 15V6.66667C18.3332 6.22464 18.1576 5.80072 17.845 5.48816C17.5325 5.17559 17.1085 5 16.6665 5H10.0832C9.80443 5.00273 9.52946 4.93551 9.28342 4.80448C9.03738 4.67346 8.82814 4.48281 8.67484 4.25L7.99984 3.25C7.84808 3.01956 7.64148 2.8304 7.39859 2.6995C7.15569 2.56859 6.88409 2.50005 6.60817 2.5H3.33317C2.89114 2.5 2.46722 2.67559 2.15466 2.98816C1.8421 3.30072 1.6665 3.72464 1.6665 4.16667V15C1.6665 15.442 1.8421 15.866 2.15466 16.1785C2.46722 16.4911 2.89114 16.6667 3.33317 16.6667H16.6665Z"
                stroke="#46afb8"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M9.77286 12.7271C11.6554 12.7271 13.182 10.6817 13.182 10.6817C13.182 10.6817 11.6554 8.63623 9.77286 8.63623C7.89036 8.63623 6.36377 10.6817 6.36377 10.6817C6.36377 10.6817 7.89036 12.7271 9.77286 12.7271Z"
                stroke="#46afb8"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path
                d="M9.76562 10.6816H9.77176"
                stroke="#46afb8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {tProject("configurationTabs?.header?.projectDetails")}
          </span>
          <span className="text-xs font-normal text-[color:var(--color-text-secondary)]">
            <strong className="font-medium text-[color:var(--color-text-primary)]">
              {tProject("detail?.labels?.createdOn")}
            </strong>{" "}
            {formatDateLabel(project?.created_at ?? "")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!isReadOnly && (
            <>
              <button
                type="button"
                onClick={() => onEdit?.(activeTab)}
                aria-label={tProject("detail?.aria?.editProject")}
                title={canEdit ? tProject("detail?.aria?.editProject") : "You don't have permission to edit this project"}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-white)] transition-colors hover:bg-[var(--color-bg-muted)]"
              >
                <FiEdit2 className="h-3.5 w-3.5 text-[color:var(--color-text-primary)]" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={tCommon("actions?.close")}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-white)] transition-colors hover:bg-[var(--color-bg-muted)]"
          >
            <img
              src={closeIcon}
              alt=""
              aria-hidden
              className="project-config-icon h-3.5 w-3.5"
            />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex h-full w-48 flex-shrink-0 flex-col overflow-hidden border-r border-[var(--color-border-default)]">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => !tab.disabled && setActiveTab(tab.id)}
                disabled={tab.disabled}
                className={`relative flex h-12 w-48 flex-shrink-0 items-center justify-between border-0 bg-transparent pl-4 pr-3 text-left text-sm transition-colors duration-200 focus:outline-none ${
                  tab.disabled
                    ? "opacity-40 cursor-not-allowed text-[color:var(--color-text-secondary)]"
                    : isActive
                      ? "!bg-[var(--color-bg-muted)] z-10 text-[color:var(--color-text-primary)] font-medium hover:bg-[var(--color-bg-muted)]"
                      : "text-[color:var(--color-text-secondary)] font-normal hover:bg-[var(--color-bg-muted)] focus-visible:bg-[var(--color-bg-muted)] active:bg-[var(--color-bg-muted)]"
                }`}
                aria-pressed={isActive}
                aria-label={tProject("configurationTabs?.aria?.tab", {
                  tab: tab.label,
                })}
              >
                <span className="truncate">{tab.label}</span>
                {isActive && (
                  <img
                    src={arrowNarrowRightIcon}
                    alt=""
                    width="16"
                    height="16"
                    aria-hidden="true"
                    className="shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 [&::-webkit-scrollbar]:hidden [scrollbar-width:none] [-ms-overflow-style:none]">
          {renderTabContent()}
        </div>
      </div>
    </div>
  );
};

export default ProjectDetailsView;
