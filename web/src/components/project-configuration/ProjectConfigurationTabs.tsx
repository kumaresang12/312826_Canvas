import type { FC } from "react";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { MdCheck } from "react-icons/md";


import { getApiErrorMessage } from "../../errors";
import {
  fetchGetArchiveProjects,
  useCreateBatchContexts,
  useCreateProjectCreate,
  useDeleteProject,
  useDeleteProjectContext,
  useEditProjectContext,
  useGetAgentSelectionPolicies,
  useGetProject,
  useGetProjectClients,
  useGetProjectIndustries,
  useGetProjectModels,
  useGetProjectTypes,
  useRemoveChatHistoryProjectContext,
  useUpdateProject,
  type CreateProjectCreateRequest,
  type GetProjectResponse,
  type ProjectAgentSelectionPolicyOption,
  type ProjectClientOption,
  type ProjectIndustryOption,
  type ProjectModelOption,
  type ProjectTypeOption,
} from "../../api/session-api";
import { useAuth } from "../../auth/hooks/useAuth";
import type { User } from "../../auth/types";
import DuplicateProjectNameDialog, {
  type DuplicateProjectContinueAction,
} from "../../components/DuplicateProjectNameDialog";
import { useProjects } from "../../contexts/ProjectsContext";
import arrowNarrowRightIcon from "../../icons/arrow-narrow-right.svg";
import saveIcon from "../../icons/save-02.svg";
import closeIcon from "../../icons/x.svg";
import { useCanvasSessionStore } from "../../stores/canvasSessionStore";
import { useEntitySyncStore } from "../../stores/useEntitySyncStore";
import type { TeamMember, TeamMemberRole } from "../TeamMembersManager";

import ProjectActivityLog from "./ProjectActivityLog";
import type {
  ProjectContextAttachmentMeta,
  ProjectContextData,
  ProjectContextPayloadItem,
} from "./ProjectContext";
import ProjectContext from "./ProjectContext";
import ProjectGeneral, {
  validateProjectGeneral,
  type ProjectGeneralErrors,
} from "./ProjectGeneral";
import type { ProjectPropertiesData } from "./ProjectProperties";
import ProjectProperties from "./ProjectProperties";
import ProjectTeamMembers from "./ProjectTeamMembers";
import { emitCustomChatMessage } from "@/utils/customMessageUtils";

type TabId =
  | "general"
  | "context"
  | "team-members"
  | "properties"
  | "activity-log";

function isTabId(value: string): value is TabId {
  return (
    value === "general" ||
    value === "context" ||
    value === "team-members" ||
    value === "properties" ||
    value === "activity-log"
  );
}

interface TabDef {
  id: TabId;
  key: string;
  disabled?: boolean;
}

const TABS: TabDef[] = [
  { id: "general", key: "general" },
  { id: "context", key: "context" },
  { id: "team-members", key: "teamMembers" },
  { id: "properties", key: "policies", disabled: true },
  { id: "activity-log", key: "activityLog" },
];

interface ProjectConfigurationTabsProps {
  className?: string;
  onSave?: (projectId?: string) => void;
  onClose?: () => void;
  /**
   * Called when the user explicitly cancels (clicks the X button) without saving.
   * When provided, takes precedence over `onClose` for the X-button click path.
   * Use this to distinguish a user-initiated cancel from a programmatic close after save.
   */
  onCancel?: () => void;
  chatSessionId?: string;
  initialTab?: TabId;
  initialTabVersion?: number;
  /** When set, the panel fetches existing project details and opens in edit mode. */
  existingProjectId?: string;
}

/** Save-state loader: 52px conic-gradient ring with a centered label below. */
const SaveLoader: FC<{ text?: string }> = ({ text = "Saving Project..." }) => (
  <div className="flex flex-col items-center justify-center gap-5">
    <div
      className="relative rounded-full animate-spin"
      style={{
        width: 52,
        height: 52,
        background:
          "conic-gradient(from 0deg, #46AFB8 0deg, #D9A439 180deg, transparent 360deg)",
      }}
    >
      <div
        className="absolute rounded-full bg-white"
        style={{ top: 5, left: 5, right: 5, bottom: 5 }}
      />
    </div>
    <span
      className="text-sm font-normal"
      style={{ color: "#74777A", letterSpacing: "0.01em" }}
    >
      {text}
    </span>
  </div>
);

function toIsoDateTimeOrNull(ddmmyyyy: string): string | null {
  const raw = ddmmyyyy.trim();
  if (!raw) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const d = Number(dd);
  const m = Number(mm);
  const y = Number(yyyy);
  if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(y))
    return null;
  const date = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Convert an ISO date string (e.g. "2026-03-12T00:00:00") to DD/MM/YYYY for the form. */
function isoDateToDdMmYyyy(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

function firstStringValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && item.trim().length > 0) {
        return item;
      }
      if (item && typeof item === "object") {
        const candidate = item as Record<string, unknown>;
        if (
          typeof candidate.value === "string" &&
          candidate.value.trim().length > 0
        ) {
          return candidate.value;
        }
        if (
          typeof candidate.name === "string" &&
          candidate.name.trim().length > 0
        ) {
          return candidate.name;
        }
      }
    }
  }
  return "";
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

function formatContextDate(value: unknown): string {
  if (typeof value !== "string") return "—";
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
  } catch {
    return "—";
  }
}

function stripAttachmentSizeSuffix(label: string): string {
  return label.replace(/\s+\((?:\d+(?:\.\d+)?)(?:KB|MB|B)\)$/i, "").trim();
}

function normalizeContextDescriptionText(value: string): string {
  return value.replace(/\*\*/g, "").replace(/\s{2,}/g, " ").trim();
}

function attachmentEntryToMeta(
  entry: unknown,
): ProjectContextAttachmentMeta | null {
  if (!entry || typeof entry !== "object") return null;
  const record = entry as Record<string, unknown>;
  const explicitFilename = String(
    record.canvas_filename ??
      record.filename ??
      record.name ??
      record.file_name ??
      "",
  ).trim();
  const minioPath = String(
    record.canvas_minio_path ??
      record.object_path ??
      record.em_minio_path ??
      record.minio_path ??
      "",
  ).trim();
  const filename =
    explicitFilename || (minioPath ? (minioPath.split("/").pop() ?? "") : "");
  if (!filename) return null;
  const size =
    typeof record.file_size === "number"
      ? record.file_size
      : typeof record.size === "number"
        ? record.size
        : undefined;
  return {
    filename,
    documentId:
      String(
        record.em_document_id ?? record.document_id ?? record.documentId ?? "",
      ).trim() || undefined,
    size,
    displayLabel:
      size != null ? `${filename} (${formatAttachmentSize(size)})` : filename,
    objectPath: minioPath || undefined,
  };
}

function serializeContexts(contexts: ProjectContextPayloadItem[]): string {
  return JSON.stringify(
    contexts.map((context) => ({
      contextId: context.contextId ?? null,
      name: context.name.trim(),
      desc: context.desc.trim(),
      files: context.files.map((file) => stripAttachmentSizeSuffix(file)),
      existingAttachments: (context.existingAttachments ?? []).map(
        (attachment) => ({
          filename: attachment.filename,
          documentId: attachment.documentId ?? null,
        }),
      ),
    })),
  );
}

function serializeTeamMembers(
  members: Array<{
    id?: string;
    first_name?: string;
    last_name?: string;
    role?: string;
    email?: string;
  }>,
): string[] {
  return (Array.isArray(members) ? members : [])
    .map((member) =>
      [
        (member.id ?? "").trim().toLowerCase(),
        (member.first_name ?? "").trim(),
        (member.last_name ?? "").trim(),
        (member.role ?? "").trim(),
        (member.email ?? "").trim().toLowerCase(),
      ].join("|"),
    )
    .sort();
}

function resolveTeamMembersFromProject(
  project: GetProjectResponse,
  user: User | null,
): TeamMember[] {
  const fromApi = Array.isArray(project.team_members)
    ? (() => {
        const seen = new Set<string>();
        return project.team_members
          .map((member, index) => {
            const firstName =
              typeof member.first_name === "string" ? member.first_name : "";
            const lastName =
              typeof member.last_name === "string" ? member.last_name : "";
            const fullName = `${firstName} ${lastName}`.trim();
            const rawUserId =
              (typeof member.id === "string" && member.id.trim()) ||
              (typeof (member as { user_id?: string }).user_id === "string" &&
                (member as { user_id: string }).user_id.trim()) ||
              "";
            const safeId = rawUserId || `member-${index + 1}`;

            return {
              id: safeId,
              name: fullName.length > 0 ? fullName : safeId,
              first_name: firstName,
              last_name: lastName,
              role: normalizeTeamMemberRole(member.role),
              email: member.email,
            } as TeamMember;
          })
          .filter((member) => {
            if (seen.has(member.id)) return false;
            seen.add(member.id);
            return true;
          });
      })()
    : [];

  return fromApi.length > 0
    ? fromApi
    : user
      ? [teamMemberFromAuthUser(user)]
      : [];
}

/** Convert API project context and attachments to ProjectContextPayloadItem[] for display. */
function apiContextToPayloadItems(
  project: GetProjectResponse,
): ProjectContextPayloadItem[] {
  const items: ProjectContextPayloadItem[] = [];

  // From project.context (structured context items)
  const rawContext = project.context;
  if (rawContext) {
    const arr = Array.isArray(rawContext) ? rawContext : [rawContext];
    arr.forEach((ctx, index) => {
      if (ctx && typeof ctx === "object") {
        const c = ctx as unknown as Record<string, unknown>;
        const name = String(c.context_title ?? c.name ?? c.title ?? "").trim();
        const desc = normalizeContextDescriptionText(
          String(c.context_description ?? c.desc ?? c.description ?? "").trim(),
        );
        const status = String(c.status ?? "active").trim() || "active";
        const existingAttachments = Array.isArray(c.attachments)
          ? c.attachments
              .map((attachment) => attachmentEntryToMeta(attachment))
              .filter(
                (attachment): attachment is ProjectContextAttachmentMeta =>
                  attachment !== null,
              )
          : [];
        const files =
          existingAttachments.length > 0
            ? existingAttachments.map(
                (attachment) => attachment.displayLabel ?? attachment.filename,
              )
            : Array.isArray(c.files)
              ? c.files.map((file) => String(file))
              : [];
        if (name || desc || files.length > 0) {
          items.push({
            name,
            desc,
            files,
            contextId: String(
              c.context_id ?? c.contextId ?? c.id ?? `context-${index}`,
            ),
            originalName: name,
            originalDesc: desc,
            status,
            originalStatus: status,
            existingAttachments,
            dateLabel: formatContextDate(
              c.updated_at ?? c.updatedAt ?? c.created_at ?? c.createdAt,
            ),
            chatSessionId: (c.chat_session_id as string | null | undefined) ?? null,
          });
        }
      }
    });
  }

  // From project.attachments (raw file list - used by ProjectDetailPage)
  // Also handles "rich" attachments that may have title/description (stored from context)
  if (
    items.length === 0 &&
    project.attachments &&
    project.attachments.length > 0
  ) {
    project.attachments.forEach((att) => {
      if (typeof att === "string") {
        items.push({
          name: att,
          desc: "",
          files: [att],
        });
      } else if (att && typeof att === "object") {
        const obj = att as Record<string, unknown>;
        // Rich context item: has title/name and/or description/desc
        const hasContextFields =
          ("title" in obj || "name" in obj) &&
          (obj.title != null ||
            obj.name != null ||
            obj.description != null ||
            obj.desc != null);
        const fileName = (obj.filename ??
          obj.name ??
          obj.file_name ??
          "Document") as string;
        const size =
          obj.size != null ? `${Math.round(Number(obj.size) / 1024)}KB` : "";
        const attachmentLabel =
          size && fileName ? `${fileName} (${size})` : fileName || undefined;
        const dot = fileName ? fileName.lastIndexOf(".") : -1;
        const resolvedName =
          hasContextFields && (obj.title || obj.name)
            ? String(obj.title ?? obj.name)
            : dot > 0
              ? fileName.slice(0, dot)
              : fileName || "Document";
        const resolvedDesc =
          hasContextFields && (obj.description || obj.desc)
            ? String(obj.description ?? obj.desc)
            : "";
        items.push({
          name: resolvedName || "Document",
          desc: resolvedDesc,
          files: fileName ? [attachmentLabel ?? fileName] : [],
          dateLabel: "—",
        });
      }
    });
  }

  return items;
}

function normalizeNameForComparison(name: string): string {
  return name.trim().toLowerCase();
}

function buildUniqueProjectName(
  baseName: string,
  takenNames: string[],
): string {
  const base = baseName.trim();
  const taken = new Set(takenNames.map(normalizeNameForComparison));
  if (!taken.has(normalizeNameForComparison(base))) return base;
  let idx = 1;
  let candidate = `${base}_${idx}`;
  while (taken.has(normalizeNameForComparison(candidate))) {
    idx += 1;
    candidate = `${base}_${idx}`;
  }
  return candidate;
}

const VALID_TEAM_MEMBER_ROLES = new Set(["owner", "editor", "member"]);

function normalizeTeamMemberRole(value: unknown): TeamMember["role"] {
  if (typeof value !== "string") return undefined;
  const role = value.trim().toLowerCase();
  if (!VALID_TEAM_MEMBER_ROLES.has(role)) return undefined;
  return role as TeamMember["role"];
}

const PROJECT_OWNER_TEAM_ROLE: TeamMemberRole = "owner";

function teamMemberFromAuthUser(user: User): TeamMember {
  const raw = (user.name || "").trim();
  let first = raw;
  let last = "";
  const space = raw.indexOf(" ");
  if (space > 0) {
    first = raw.slice(0, space).trim();
    last = raw.slice(space + 1).trim();
  }
  if (!first) {
    first = (user.email?.split("@")[0] ?? "User").trim() || "User";
  }
  const displayName = raw || `${first} ${last}`.trim() || user.email || user.id;
  const resolvedId =
    user.id?.trim() ||
    (user.email ? `email:${user.email.trim().toLowerCase()}` : "current-user");
  return {
    id: resolvedId,
    name: displayName,
    first_name: first,
    last_name: last,
    email: user.email,
    role: PROJECT_OWNER_TEAM_ROLE,
  };
}

type TeamMemberApiPayload = {
  id: string;
  first_name: string;
  last_name: string;
  role: string;
  email: string;
};

function resolveTeamMembersForApi(
  mapped: TeamMemberApiPayload[],
  authUser: User | null,
): TeamMemberApiPayload[] {
  if (mapped.length > 0) return mapped;
  if (authUser) {
    const o = teamMemberFromAuthUser(authUser);
    return [
      {
        id: o.id,
        first_name: o.first_name,
        last_name: o.last_name,
        role: o.role ?? PROJECT_OWNER_TEAM_ROLE,
        email: o.email ?? "",
      },
    ];
  }
  return [];
}

function extractApiErrorMessage(
  err: unknown,
  tProject: (key: string) => string,
): string {
  const defaultMsg = tProject("configurationTabs?.messages?.saveFailedDefault");
  if (err instanceof Error) {
    const raw = err.message;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (typeof parsed.detail === "string") return parsed.detail;
        if (
          parsed.detail &&
          typeof parsed.detail === "object" &&
          typeof parsed.detail.detail === "string"
        )
          return parsed.detail.detail;
        if (typeof parsed.message === "string") return parsed.message;
      }
      return raw || defaultMsg;
    } catch {
      return raw || defaultMsg;
    }
  }
  if (typeof err === "string") return err;
  return defaultMsg;
}

const ProjectConfigurationTabs: FC<ProjectConfigurationTabsProps> = ({
  className = "",
  onSave,
  onClose,
  onCancel,
  chatSessionId,
  initialTab,
  initialTabVersion,
  existingProjectId,
}) => {
  const { t: tProject } = useTranslation("project");
  const getTabLabel = useCallback(
    (tabKey: string) => tProject(`configurationTabs?.tabs?.${tabKey}`),
    [tProject],
  );
  const tabStorageKey = `project-config-active-tab:${chatSessionId ?? "default"}:${existingProjectId ?? "new"}`;
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    if (typeof window === "undefined") return "general";
    const savedTab = window.sessionStorage.getItem(tabStorageKey) ?? "";
    return isTabId(savedTab) ? savedTab : "general";
  });
  const previousTabStorageKeyRef = useRef(tabStorageKey);
  const skipNextTabStorageWriteRef = useRef(false);
  const lastInitialTabVersionRef = useRef<number | undefined>(undefined);
  const DEFAULT_HEIGHT_PX = 340;
  const MIN_HEIGHT_PX = 70;
  const MAX_HEIGHT_RATIO = 0.75;
  const FALLBACK_VIEWPORT_HEIGHT_PX = 900;
  const getMaxHeightPx = () =>
    Math.round(
      (typeof window !== "undefined"
        ? window.innerHeight
        : FALLBACK_VIEWPORT_HEIGHT_PX) * MAX_HEIGHT_RATIO,
    );

  const [heightPx, setHeightPx] = useState(() =>
    Math.min(DEFAULT_HEIGHT_PX, getMaxHeightPx()),
  );
  const dragStartRef = useRef<{ y: number; height: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const createProjectCreate = useCreateProjectCreate();
  const createBatchContexts = useCreateBatchContexts();
  const deleteProject = useDeleteProject();
  const editProjectContext = useEditProjectContext();
  const deleteProjectContext = useDeleteProjectContext();
  const removeChatHistoryProjectContext = useRemoveChatHistoryProjectContext();
  const getProject = useGetProject();
  const updateProject = useUpdateProject();
  const getProjectClients = useGetProjectClients();
  const getProjectIndustries = useGetProjectIndustries();
  const getProjectModels = useGetProjectModels();
  const getProjectTypes = useGetProjectTypes();
  const getAgentSelectionPolicies = useGetAgentSelectionPolicies();
  const chatId = useCanvasSessionStore((s) => s.chatId);
  const setSessionIds = useCanvasSessionStore((s) => s.setSessionIds);
  const resetActivityLogState = useCanvasSessionStore(
    (s) => s.resetActivityLogState,
  );
  const markProjectUpdated = useEntitySyncStore((s) => s.markProjectUpdated);

  // --- Edit mode state ---
  const [isEditMode, setIsEditMode] = useState(false);
  const [loadingProject, setLoadingProject] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editProjectId, setEditProjectId] = useState<string | null>(null);
  const projectFetchedRef = useRef<string | null>(null);
  const prefillingProjectIdRef = useRef<string | null>(null);
  const editBaselineRef = useRef<string | null>(null);
  const loadedContextsRef = useRef<ProjectContextPayloadItem[]>([]);

  // --- Form state (declare before any effect that calls these setters — avoids broken updates / silent save) ---
  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [contextData, setContextData] = useState<ProjectContextData>({
    client: "",
    industry: "",
    contexts: [],
  });
  // Ref always mirrors the latest contextData — updated every render so handleSaveClick
  // always reads the most recent value regardless of which code path called setContextData.
  const contextDataRef = useRef<ProjectContextData>(contextData);
  contextDataRef.current = contextData;
  // Accumulates File objects associated with the current project. Used as a stable fallback
  // when contextData.attachments is temporarily reset by the nonce refresh machinery.
  const pendingAttachmentsRef = useRef<File[]>([]);
  useEffect(() => {
    // The panel stays mounted (toggled via display:none), so clear the ref whenever
    // the bound project changes to prevent attachments leaking across projects.
    pendingAttachmentsRef.current = [];
  }, [existingProjectId]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [propertiesData, setPropertiesData] = useState<ProjectPropertiesData>({
    models: "",
    agentSelectionPolicy: "",
  });
  const [githubRepoLink, setGithubRepoLink] = useState("");
  const [branchName, setBranchName] = useState("");
  const [patToken, setPatToken] = useState("");
  const [generalErrors, setGeneralErrors] = useState<ProjectGeneralErrors>({});
  const { addProject, removeProject, projects, refreshProjects } = useProjects();
  const { user } = useAuth();

  // --- Duplicate name modal state ---
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [duplicateEnteredName, setDuplicateEnteredName] = useState("");
  const [duplicateSuggestedName, setDuplicateSuggestedName] = useState("");
  const duplicateNameResolveRef = useRef<((proceed: boolean) => void) | null>(
    null,
  );
  const [archivedProjectNames, setArchivedProjectNames] = useState<string[]>(
    [],
  );

  // Fetch archived project names once so duplicate checks include archived projects
  useEffect(() => {
    fetchGetArchiveProjects()
      .then((items) =>
        setArchivedProjectNames(items.map((p) => p.project_name)),
      )
      .catch(() => {
        /* best-effort */
      });
  }, []);

  // Clear fetch guard when not bound to an existing project (create flow)
  useEffect(() => {
    if (!existingProjectId) {
      projectFetchedRef.current = null;
      prefillingProjectIdRef.current = null;
    }
  }, [existingProjectId]);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;

    if (
      initialTabVersion !== undefined &&
      lastInitialTabVersionRef.current !== initialTabVersion
    ) {
      lastInitialTabVersionRef.current = initialTabVersion;
      if (initialTab && isTabId(initialTab)) {
        skipNextTabStorageWriteRef.current = true;
        setActiveTab(initialTab);
      }
      return;
    }

    if (previousTabStorageKeyRef.current !== tabStorageKey) {
      const savedTab = window.sessionStorage.getItem(tabStorageKey) ?? "";
      skipNextTabStorageWriteRef.current = true;
      setActiveTab(isTabId(savedTab) ? savedTab : "general");
      previousTabStorageKeyRef.current = tabStorageKey;
    }
  }, [initialTab, initialTabVersion, tabStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (skipNextTabStorageWriteRef.current) {
      skipNextTabStorageWriteRef.current = false;
      return;
    }

    window.sessionStorage.setItem(tabStorageKey, activeTab);
  }, [activeTab, tabStorageKey]);

  // --- Dropdown data from API ---
  const [clientOptions, setClientOptions] = useState<ProjectClientOption[]>([]);
  const [industryOptions, setIndustryOptions] = useState<
    ProjectIndustryOption[]
  >([]);
  const [modelOptions, setModelOptions] = useState<ProjectModelOption[]>([]);
  const [projectTypeOptions, setProjectTypeOptions] = useState<
    ProjectTypeOption[]
  >([]);
  const [agentSelectionPolicyOptions, setAgentSelectionPolicyOptions] =
    useState<ProjectAgentSelectionPolicyOption[]>([]);
  const dropdownsFetchedRef = useRef(false);
  const [openAddContextNonce, setOpenAddContextNonce] = useState(0);
  const [openEditContextNonce, setOpenEditContextNonce] = useState(0);
  const [openEditContextId, setOpenEditContextId] = useState<string | null>(
    null,
  );
  const [openEditContextTitle, setOpenEditContextTitle] = useState<
    string | null
  >(null);
  // Set to true when a context-tab action was requested so project load doesn't override activeTab.
  const pendingContextActionRef = useRef(false);
  // Set to true when the user explicitly clicks a tab so auto-navigation doesn't override their choice.
  const userSelectedTabRef = useRef(false);
  // Bumped to force a project reload when the edit panel is opened from the read-only details view,
  // ensuring stale context data is refreshed before the edit nonce effect tries to find the context.
  const [contextRefreshNonce, setContextRefreshNonce] = useState(0);

  const applyContextOpenRequest = useCallback(
    (detail?: {
      projectId?: string;
      openAddPanel?: boolean;
      openEditPanel?: boolean;
      contextId?: string;
      contextTitle?: string;
    }) => {
      if (!detail) return;
      const targetProjectId = detail.projectId;

      if (
        targetProjectId &&
        existingProjectId &&
        targetProjectId !== existingProjectId
      ) {
        return;
      }

      setActiveTab("context");
      // Mark as user-chosen so the project re-fetch (triggered by
      // contextRefreshNonce below) does not yank the tab back to "general"
      // even if pendingContextActionRef is cleared early by onEditContextOpened.
      userSelectedTabRef.current = true;
      pendingContextActionRef.current = true;
      if (detail.openAddPanel) {
        setOpenAddContextNonce((prev) => prev + 1);
      }
      if (detail.openEditPanel && detail.contextId) {
        setOpenEditContextId(detail.contextId);
        setOpenEditContextTitle(detail.contextTitle ?? null);
        setOpenEditContextNonce((prev) => prev + 1);
        // Force a fresh project reload so stale context data is updated before the edit form opens.
        prefillingProjectIdRef.current = null;
        setContextRefreshNonce((prev) => prev + 1);
      }
    },
    [existingProjectId],
  );

  useEffect(() => {
    const handleOpenContextTab = (event: Event) => {
      const customEvent = event as CustomEvent<{
        projectId?: string;
        openAddPanel?: boolean;
        openEditPanel?: boolean;
        contextId?: string;
        contextTitle?: string;
      }>;
      applyContextOpenRequest(customEvent.detail);
    };

    window.addEventListener(
      "project-open-context-tab",
      handleOpenContextTab as EventListener,
    );
    return () => {
      window.removeEventListener(
        "project-open-context-tab",
        handleOpenContextTab as EventListener,
      );
    };
  }, [applyContextOpenRequest]);

  useEffect(() => {
    const win = window as Window & {
      __pendingProjectContextAction?: {
        projectId?: string;
        openAddPanel?: boolean;
        openEditPanel?: boolean;
        contextId?: string;
        contextTitle?: string;
      };
    };
    const pending = win.__pendingProjectContextAction;
    if (!pending) return;

    applyContextOpenRequest(pending);
    win.__pendingProjectContextAction = undefined;
  }, [applyContextOpenRequest, existingProjectId]);

  // When a chat bookmark is added/removed while the panel is open, refresh the
  // context list so the panel shows the current DB state rather than stale data.
  useEffect(() => {
    if (!existingProjectId) return;
    const handleProjectSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ projectId?: string }>).detail;
      if (detail?.projectId && detail.projectId !== existingProjectId) return;
      prefillingProjectIdRef.current = null;
      setContextRefreshNonce((prev) => prev + 1);
    };
    window.addEventListener("project-saved", handleProjectSaved);
    return () => window.removeEventListener("project-saved", handleProjectSaved);
  }, [existingProjectId]);

  useEffect(() => {
    if (dropdownsFetchedRef.current) return;
    dropdownsFetchedRef.current = true;

    getProjectClients()
      .then((clients) => setClientOptions(clients))
      .catch((err) =>
        console.warn("[ProjectConfigurationTabs] Failed to fetch clients", err),
      );

    getProjectIndustries()
      .then((industries) => setIndustryOptions(industries))
      .catch((err) =>
        console.warn(
          "[ProjectConfigurationTabs] Failed to fetch industries",
          err,
        ),
      );

    getProjectModels()
      .then((models) => setModelOptions(models))
      .catch((err) =>
        console.warn("[ProjectConfigurationTabs] Failed to fetch models", err),
      );

    getProjectTypes()
      .then((types) => setProjectTypeOptions(types))
      .catch((err) =>
        console.warn(
          "[ProjectConfigurationTabs] Failed to fetch project types",
          err,
        ),
      );

    getAgentSelectionPolicies()
      .then((policies) => setAgentSelectionPolicyOptions(policies))
      .catch((err) =>
        console.warn(
          "[ProjectConfigurationTabs] Failed to fetch agent selection policies",
          err,
        ),
      );
  }, [
    getProjectClients,
    getProjectIndustries,
    getProjectModels,
    getProjectTypes,
    getAgentSelectionPolicies,
  ]);

  // Reset the "user has navigated away from General" guard whenever a
  // *different* project is loaded.  We do this here (not inside the async
  // project-fetch callback) so it only fires on an actual project change and
  // not on every contextRefreshNonce reload of the same project.
  const prevExistingProjectIdRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (prevExistingProjectIdRef.current === existingProjectId) return;
    prevExistingProjectIdRef.current = existingProjectId;
    userSelectedTabRef.current = false;
  }, [existingProjectId]);
  useEffect(() => {
    if (!existingProjectId) return;
    if (prefillingProjectIdRef.current === existingProjectId) return;
    // contextRefreshNonce is included as a dependency so the effect re-runs when forced.
    void contextRefreshNonce;

    let isCancelled = false;
    setLoadingProject(true);

    getProject(existingProjectId)
      .then((project: GetProjectResponse) => {
        if (isCancelled) return;
        setSaveError(null);
        const itsmCfg = project.external_config?.itsm ?? null;
        setEditProjectId(project.project_id);
        setIsEditMode(true);
        const nextProjectName = project.project_name ?? "";
        const nextProjectType = project.project_type ?? "";
        const nextDescription = project.description ?? "";
        const nextStartDate = isoDateToDdMmYyyy(project.project_start_date);
        const nextEndDate = isoDateToDdMmYyyy(project.project_end_date);
        setProjectName(nextProjectName);
        setProjectType(nextProjectType);
        setDescription(nextDescription);
        setStartDate(nextStartDate);
        setEndDate(nextEndDate);
        setGithubRepoLink((itsmCfg?.github_url ?? "").toString());
        setBranchName((itsmCfg?.github_branch ?? "").toString());
        setPatToken((itsmCfg?.github_token ?? "").toString());
        const initialContexts = apiContextToPayloadItems(project);
        loadedContextsRef.current = initialContexts;
        setContextData({
          client: firstStringValue(project.client),
          industry: firstStringValue(project.industry),
          attachments: [],
          contexts: initialContexts,
        });
        const resolvedTeamMembers = resolveTeamMembersFromProject(
          project,
          user,
        );
        setTeamMembers(resolvedTeamMembers);
        setPropertiesData({
          models: firstStringValue(project.models),
          agentSelectionPolicy: firstStringValue(
            project.agent_selection_policy,
          ),
        });
        editBaselineRef.current = JSON.stringify({
          projectName: (nextProjectName ?? "").trim(),
          projectType: (nextProjectType ?? "").trim(),
          description: (nextDescription ?? "").trim(),
          startDate: nextStartDate,
          endDate: nextEndDate,
          client: (firstStringValue(project.client) ?? "").trim(),
          industry: (firstStringValue(project.industry) ?? "").trim(),
          models: (firstStringValue(project.models) ?? "").trim(),
          agentSelectionPolicy: (
            firstStringValue(project.agent_selection_policy) ?? ""
          ).trim(),
          githubRepoLink: ((itsmCfg?.github_url ?? "") as string).trim(),
          branchName: ((itsmCfg?.github_branch ?? "") as string).trim(),
          patToken: ((itsmCfg?.github_token ?? "") as string).trim(),
          contexts: serializeContexts(initialContexts),
          teamMembers: serializeTeamMembers(resolvedTeamMembers),
        });
        setGeneralErrors({});
        // Only switch to General tab if no context-tab action is pending AND the
        // user has not explicitly navigated to a different tab already.
        if (!pendingContextActionRef.current && !userSelectedTabRef.current) {
          setActiveTab("general");
        }
        prefillingProjectIdRef.current = existingProjectId;
        console.info(
          "[ProjectConfigurationTabs] Loaded existing project:",
          project.project_id,
        );
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error(
            "[ProjectConfigurationTabs] Failed to fetch project",
            err,
          );
        }
      })
      .finally(() => {
        if (!isCancelled) setLoadingProject(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [contextRefreshNonce, existingProjectId, getProject, user]);

  // Keep General tab name in sync when the project is renamed from the sidebar (ProjectsContext).
  useEffect(() => {
    if (!existingProjectId) return;
    const row = projects.find((p) => p.project_id === existingProjectId);
    if (!row) return;
    setProjectName((prev) =>
      row.project_name !== prev ? row.project_name : prev,
    );
  }, [existingProjectId, projects]);

  // Reset form state when existingProjectId becomes undefined (e.g., switching to a new tab)
  useEffect(() => {
    if (existingProjectId) return;
    projectFetchedRef.current = null;
    prefillingProjectIdRef.current = null;
    editBaselineRef.current = null;
    setEditProjectId(null);
    setIsEditMode(false);
    setSaveError(null);
    setProjectName("");
    setDescription("");
    setStartDate("");
    setEndDate("");
    setContextData({
      client: "",
      industry: "",
      contexts: [],
    });
    setTeamMembers([]);
    setPropertiesData({
      models: "",
      agentSelectionPolicy: "",
    });
    setGithubRepoLink("");
    setBranchName("");
    setPatToken("");
    setGeneralErrors({});
  }, [existingProjectId]);

  // When team is still empty, default to the signed-in user as owner (create, or edit after load / late auth).
  // Skip while loading an existing project so we do not briefly inject the owner before API data applies.
  useEffect(() => {
    if (!user) return;
    if (existingProjectId && loadingProject) return;
    setTeamMembers((prev) =>
      prev.length > 0 ? prev : [teamMemberFromAuthUser(user)],
    );
  }, [user, existingProjectId, loadingProject]);

  const validate = (): boolean => {
    // Duplicate detection is handled in handleSaveClick (modal + auto-suffix),
    // so validation here checks only field format/rules.
    const existingProjectNames: string[] = [];
    const errors = validateProjectGeneral(
      { projectName, description, startDate, endDate },
      existingProjectNames,
    );
    setGeneralErrors(errors);
    if (Object.keys(errors).length > 0) {
      const msg = [
        errors.projectName,
        errors.description,
        errors.startDate,
        errors.endDate,
      ]
        .filter(Boolean)
        .join(" ");
      setSaveError(msg || tProject("configurationTabs?.messages?.fixGeneralFields"));
      setActiveTab("general");
      return false;
    }
    return true;
  };

  const handleContextChange = useCallback(
    (partial: Partial<ProjectContextData>) => {
      if (partial.attachments !== undefined && partial.attachments.length > 0) {
        // Merge incoming File objects into the stable ref — never cleared by nonce resets.
        // (attachments: [] signals a nonce reset, not a user deletion — don't clear the ref.)
        const existing = pendingAttachmentsRef.current;
        const existingKeys = new Set(existing.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
        const incoming = partial.attachments.filter(
          (f) => !existingKeys.has(`${f.name}-${f.size}-${f.lastModified}`),
        );
        if (incoming.length > 0) {
          pendingAttachmentsRef.current = [...existing, ...incoming];
        }
      }
      // Keep contextDataRef in sync immediately so handleSaveClick reads the latest
      // values even before the async setContextData re-render completes.
      contextDataRef.current = { ...contextDataRef.current, ...partial };
      setContextData((prev) => ({ ...prev, ...partial }));
    },
    [],
  );

  const findAttachmentFiles = useCallback(
    (labels: string[], attachments: File[]) => {
      return labels.reduce<File[]>((matched, label) => {
        const normalizedLabel = stripAttachmentSizeSuffix(label);
        const file = attachments.find(
          (attachment) =>
            attachment.name === normalizedLabel ||
            attachment.name.endsWith(`/${normalizedLabel}`) ||
            normalizedLabel === attachment.name.split("/").pop(),
        );
        if (file) {
          matched.push(file);
        }
        return matched;
      }, []);
    },
    [],
  );

  const syncEditedContexts = useCallback(
    async (
      projectId: string,
      contexts: ProjectContextPayloadItem[],
      attachments: File[],
    ) => {
      const existingContexts = contexts.filter(
        (
          context,
        ): context is ProjectContextPayloadItem & { contextId: string } =>
          typeof context.contextId === "string" &&
          context.contextId.trim().length > 0,
      );

      for (const context of existingContexts) {
        const currentFiles = context.files.map((file) =>
          stripAttachmentSizeSuffix(file),
        );
        const originalFiles = (context.existingAttachments ?? []).map(
          (attachment) => stripAttachmentSizeSuffix(attachment.filename),
        );
        const retainedExistingAttachments = (
          context.existingAttachments ?? []
        ).filter((attachment) =>
          currentFiles.includes(stripAttachmentSizeSuffix(attachment.filename)),
        );
        const newFiles = findAttachmentFiles(context.files, attachments).filter(
          (file) =>
            !retainedExistingAttachments.some(
              (attachment) => attachment.filename === file.name,
            ),
        );
        const documentList = [
          ...retainedExistingAttachments.map((attachment) => ({
            filename: attachment.filename,
            status: context.status ?? "active",
            ...(attachment.documentId
              ? { document_id: attachment.documentId }
              : {}),
          })),
          ...newFiles.map((file) => ({
            filename: file.name,
            status: context.status ?? "active",
          })),
        ];
        const titleChanged =
          (context.name ?? "").trim() !==
          (context.originalName ?? context.name ?? "").trim();
        const descriptionChanged =
          (context.desc ?? "").trim() !==
          (context.originalDesc ?? context.desc ?? "").trim();
        const statusChanged =
          (context.status ?? "active").trim().toLowerCase() !==
          (context.originalStatus ?? context.status ?? "active")
            .trim()
            .toLowerCase();
        const filesChanged =
          JSON.stringify(currentFiles) !== JSON.stringify(originalFiles);

        if (!titleChanged && !descriptionChanged && !filesChanged && !statusChanged) {
          continue;
        }

        if (documentList.length === 0) {
          throw new Error(
            "At least one document is required to update a context.",
          );
        }

        await editProjectContext(context.contextId, {
          project_id: projectId,
          ...(titleChanged ? { context_title: context.name.trim() } : {}),
          ...(descriptionChanged
            ? { context_description: context.desc.trim() }
            : {}),
          document_list: documentList,
          files: newFiles,
        });
      }
    },
    [editProjectContext, findAttachmentFiles],
  );

  const createNewContexts = useCallback(
    async (
      projectId: string,
      contexts: ProjectContextPayloadItem[],
      attachments: File[],
    ) => {
      const newContexts = contexts.filter(
        (context) => !context.contextId && context.files.length > 0,
      );
      if (newContexts.length === 0) return;

      const allFiles: File[] = [];
      const contextsPayload: { name: string; desc: string; files: string }[] =
        [];

      for (const context of newContexts) {
        const matchedFiles = findAttachmentFiles(context.files, attachments);
        if (matchedFiles.length === 0) continue;
        const indices: number[] = [];
        matchedFiles.forEach((file) => {
          indices.push(allFiles.length);
          allFiles.push(file);
        });
        contextsPayload.push({
          name:
            context.name || tProject("configurationTabs?.messages?.contextDefaultName"),
          desc: context.desc ?? "",
          files: indices.join(","),
        });
      }

      if (contextsPayload.length === 0 || allFiles.length === 0) return;

      await createBatchContexts({
        project_id: projectId,
        contexts: contextsPayload,
        files: allFiles,
      });
    },
    [createBatchContexts, findAttachmentFiles],
  );

  const deleteRemovedContexts = useCallback(
    async (projectId: string, currentContexts: ProjectContextPayloadItem[]) => {
      const currentIds = new Set(
        currentContexts
          .filter((c) => typeof c.contextId === "string" && c.contextId.trim().length > 0)
          .map((c) => c.contextId as string),
      );

      const removed = loadedContextsRef.current.filter(
        (c) => typeof c.contextId === "string" && c.contextId.trim().length > 0 && !currentIds.has(c.contextId as string),
      );

      for (const ctx of removed) {
        const contextId = ctx.contextId as string;
        if (ctx.chatSessionId) {
          await removeChatHistoryProjectContext(projectId, ctx.chatSessionId);
          window.dispatchEvent(
            new CustomEvent("project-context-boundary-removed", {
              detail: { chatSessionId: ctx.chatSessionId, projectId },
            }),
          );
        } else {
          await deleteProjectContext(projectId, contextId);
        }
      }
    },
    [deleteProjectContext, removeChatHistoryProjectContext],
  );

  const handleSaveClick = async () => {
    if (isSaving) return;
    setSaveError(null);
    if (!validate()) return;

    const mappedTeamMembers = teamMembers.map((member) => ({
      id: member.id,
      first_name: member.first_name,
      last_name: member.last_name,
      role: member.role ?? "",
      email: member.email ?? "",
    }));
    const teamMembersForApi = resolveTeamMembersForApi(mappedTeamMembers, user);

    // Read from ref to get the latest context data even if React hasn't re-rendered yet
    // (ProjectContext fires onChange via useEffect which may not have committed to state).
    const latestContextData = contextDataRef.current;
    const formData = {
      projectName: projectName.trim(),
      projectType: projectType.trim(),
      description: description.trim(),
      startDate: startDate || null,
      endDate: endDate || null,
      client: latestContextData.client,
      industry: latestContextData.industry,
      context: latestContextData.contexts ?? [],
      teamMembers: teamMembersForApi,
      models: propertiesData.models,
      agentSelectionPolicy: propertiesData.agentSelectionPolicy,
      githubRepoLink: githubRepoLink.trim(),
      branchName: branchName.trim(),
      patToken: patToken.trim(),
    };
    let finalProjectName = formData.projectName;
    // Use pendingAttachmentsRef as the authoritative source — it accumulates File objects
    // from handleContextChange and is never cleared by nonce resets (unlike contextData.attachments).
    const contextAttachments =
      latestContextData.attachments && latestContextData.attachments.length > 0
        ? [...latestContextData.attachments]
        : [...pendingAttachmentsRef.current];
    const buildBatchContextsPayload = (
      contexts: ProjectContextPayloadItem[],
      attachments: File[],
    ): {
      contextsPayload: { name: string; desc: string; files: string }[];
      allFiles: File[];
    } => {
      const allFiles: File[] = [];
      const contextsPayload: { name: string; desc: string; files: string }[] =
        [];
      const contextsWithAttachments = contexts.filter(
        (ctx) => ctx.files && ctx.files.length > 0,
      );

      for (const ctx of contextsWithAttachments) {
        const indices: number[] = [];
        for (const att of ctx.files) {
          const fileName =
            typeof att === "string" ? att.trim() : String(att).trim();
          const file = attachments.find(
            (candidate) =>
              candidate.name === fileName ||
              candidate.name.endsWith(`/${fileName}`) ||
              fileName === candidate.name.split("/").pop(),
          );
          if (file) {
            indices.push(allFiles.length);
            allFiles.push(file);
          }
        }
        if (indices.length > 0) {
          contextsPayload.push({
            name:
              ctx.name || tProject("configurationTabs?.messages?.contextDefaultName"),
            desc: ctx.desc ?? "",
            files: indices.join(","),
          });
        }
      }

      if (contextsPayload.length === 0 && attachments.length > 0) {
        contextsPayload.push({
          name:
            finalProjectName ||
            tProject("configurationTabs?.messages?.projectContextDefaultName"),
          desc: formData.description || "",
          files: attachments.map((_, index) => index).join(","),
        });
        return { contextsPayload, allFiles: [...attachments] };
      }

      return { contextsPayload, allFiles };
    };

    if (isEditMode && editBaselineRef.current) {
      const current = JSON.stringify({
        projectName: (formData.projectName ?? "").trim(),
        projectType: (formData.projectType ?? "").trim(),
        description: (formData.description ?? "").trim(),
        startDate: formData.startDate || "",
        endDate: formData.endDate || "",
        client: (formData.client ?? "").trim(),
        industry: (formData.industry ?? "").trim(),
        models: (formData.models ?? "").trim(),
        agentSelectionPolicy: (formData.agentSelectionPolicy ?? "").trim(),
        contexts: serializeContexts(formData.context),
        teamMembers: serializeTeamMembers(teamMembers),
      });

      if (current === editBaselineRef.current) {
        setSaveError(tProject("configurationTabs?.messages?.noChangesToUpdate"));
        return;
      }
    }

    // --- Duplicate name check (create + edit, includes archived projects) ---
    {
      const activeTakenNames = projects
        .filter((p) => !(isEditMode && p.project_id === editProjectId))
        .map((p) => p.project_name);
      const allTakenNames = [...activeTakenNames, ...archivedProjectNames];
      const isDuplicate = allTakenNames.some(
        (n) =>
          normalizeNameForComparison(n) ===
          normalizeNameForComparison(finalProjectName),
      );
      if (isDuplicate) {
        const suggested = buildUniqueProjectName(
          finalProjectName,
          allTakenNames,
        );
        setDuplicateEnteredName(finalProjectName);
        setDuplicateSuggestedName(suggested);
        setShowDuplicateModal(true);
        const shouldProceed = await new Promise<boolean>((resolve) => {
          duplicateNameResolveRef.current = resolve;
        });
        duplicateNameResolveRef.current = null;
        if (!shouldProceed) {
          setActiveTab("general");
          return;
        }
        finalProjectName = suggested;
      }
    }

    try {
      setIsSaving(true);
      if (isEditMode && editProjectId) {
        // --- Update existing project ---
        const industryArray = formData.industry
          ? formData.industry
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        const modelsArray = formData.models
          ? formData.models
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

        const updatePayload: Parameters<typeof updateProject>[1] = {
          project_name: finalProjectName,
          project_type: formData.projectType || null,
          client: formData.client || null,
          industry: industryArray.length > 0 ? industryArray : null,
          team_members: formData.teamMembers.map((m) => ({
            id: m.id,
            first_name: m.first_name,
            last_name: m.last_name,
            role: m.role,
            email: m.email,
          })),
          models: modelsArray.length > 0 ? modelsArray : null,
          agent_selection_policy: formData.agentSelectionPolicy || null,
          description: formData.description || null,
          project_start_date: formData.startDate
            ? toIsoDateTimeOrNull(formData.startDate)
            : null,
          project_end_date: formData.endDate
            ? toIsoDateTimeOrNull(formData.endDate)
            : null,
        };

        if ((formData.projectType ?? "").trim().toUpperCase() === "ITSM") {
          updatePayload.itsm_config = {
            github_url: (formData.githubRepoLink || "").trim(),
            github_branch: (formData.branchName || "").trim(),
            github_token: (formData.patToken || "").trim(),
          };
        }

        await updateProject(editProjectId, updatePayload);
        await deleteRemovedContexts(editProjectId, formData.context);
        await syncEditedContexts(
          editProjectId,
          formData.context,
          contextAttachments,
        );
        await createNewContexts(
          editProjectId,
          formData.context,
          contextAttachments,
        );

        const refreshedProject = await getProject(editProjectId);
        const refreshedTeamMembers = resolveTeamMembersFromProject(
          refreshedProject,
          user,
        );
        const refreshedContexts = apiContextToPayloadItems(refreshedProject);
        loadedContextsRef.current = refreshedContexts;
        const refreshedProjectName =
          refreshedProject.project_name ?? finalProjectName;
        const refreshedProjectType =
          refreshedProject.project_type ?? formData.projectType;
        const refreshedDescription =
          refreshedProject.description ?? formData.description;
        const refreshedStartDate = isoDateToDdMmYyyy(
          refreshedProject.project_start_date,
        );
        const refreshedEndDate = isoDateToDdMmYyyy(
          refreshedProject.project_end_date,
        );

        setProjectName(refreshedProjectName);
        setProjectType(refreshedProjectType);
        setDescription(refreshedDescription);
        setStartDate(refreshedStartDate);
        setEndDate(refreshedEndDate);
        setContextData({
          client: firstStringValue(refreshedProject.client),
          industry: firstStringValue(refreshedProject.industry),
          attachments: [],
          contexts: refreshedContexts,
        });
        setTeamMembers(refreshedTeamMembers);
        setPropertiesData({
          models: firstStringValue(refreshedProject.models),
          agentSelectionPolicy: firstStringValue(
            refreshedProject.agent_selection_policy,
          ),
        });
        editBaselineRef.current = JSON.stringify({
          projectName: (refreshedProjectName ?? "").trim(),
          projectType: (refreshedProjectType ?? "").trim(),
          description: (refreshedDescription ?? "").trim(),
          startDate: refreshedStartDate,
          endDate: refreshedEndDate,
          client: (firstStringValue(refreshedProject.client) ?? "").trim(),
          industry: (firstStringValue(refreshedProject.industry) ?? "").trim(),
          models: (firstStringValue(refreshedProject.models) ?? "").trim(),
          agentSelectionPolicy: (
            firstStringValue(refreshedProject.agent_selection_policy) ?? ""
          ).trim(),
          contexts: serializeContexts(refreshedContexts),
          teamMembers: serializeTeamMembers(refreshedTeamMembers),
        });

        const previousProjectName =
          projects
            .find((project) => project.project_id === editProjectId)
            ?.project_name?.trim() ?? "";
        const nextProjectName = finalProjectName.trim();
        if (nextProjectName && nextProjectName !== previousProjectName) {
          markProjectUpdated({
            projectId: editProjectId,
            project_name: nextProjectName,
            previous_project_name: previousProjectName || undefined,
            kind: "renamed",
          });
        }
        useCanvasSessionStore.getState().setProjectTeamMembers(
          editProjectId,
          formData.teamMembers.map((member) => ({
            user_id: member.id,
            role: member.role,
            name:
              `${member.first_name} ${member.last_name}`.trim() ||
              member.email ||
              member.id,
            email: member.email || undefined,
          })),
        );
        pendingAttachmentsRef.current = [];
        refreshProjects();
        onSave?.(editProjectId ?? undefined);
        onClose?.();
        window.dispatchEvent(
          new CustomEvent("project-saved", {
            detail: {
              projectId: editProjectId,
              projectName: refreshedProjectName,
            },
          }),
        );
        window.dispatchEvent(
          new CustomEvent("project-saved-send-to-chat", {
            detail: {
              message: tProject("configurationTabs?.messages?.projectUpdated"),
              ihMessage: tProject("configurationTabs?.messages?.projectUpdatedWithName",
                { name: refreshedProjectName },
              ),
              chatSessionId,
            },
          }),
        );
      } else {
        // --- Create new project ---
        const resolvedChatSessionId = chatSessionId ?? chatId ?? null;
        const industryArray = formData.industry
          ? formData.industry
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        const modelsArray = formData.models
          ? formData.models
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

        const createPayload: CreateProjectCreateRequest = {
          project_name: finalProjectName,
          project_type: formData.projectType ?? "",
          chat_session_id: resolvedChatSessionId,
          client: formData.client,
          industry:
            industryArray.length > 0
              ? industryArray.join(",")
              : formData.industry,
          team_members: formData.teamMembers.map((m) => ({
            id: m.id,
            first_name: m.first_name,
            last_name: m.last_name,
            role: m.role,
            email: m.email,
          })),
          models:
            modelsArray.length > 0 ? modelsArray.join(",") : formData.models,
          agent_selection_policy: formData.agentSelectionPolicy,
          description: formData.description,
          attachments: [],
          project_start_date: formData.startDate
            ? toIsoDateTimeOrNull(formData.startDate)
            : null,
          project_end_date: formData.endDate
            ? toIsoDateTimeOrNull(formData.endDate)
            : null,
        };

        if ((formData.projectType ?? "").trim().toUpperCase() === "ITSM") {
          createPayload.itsm_config = {
            github_url: (formData.githubRepoLink || "").trim(),
            github_branch: (formData.branchName || "").trim(),
            github_token: (formData.patToken || "").trim(),
          };
        }

        const res = await createProjectCreate(createPayload);
        const createContextsRequest = buildBatchContextsPayload(
          formData.context,
          contextAttachments,
        );

        setSessionIds({
          projectId: res.project_id,
          projectName: finalProjectName,
        });

        addProject(finalProjectName, res.project_id);

        useCanvasSessionStore.getState().setProjectTeamMembers(
          res.project_id,
          formData.teamMembers.map((member) => ({
            user_id: member.id,
            role: member.role,
            name:
              `${member.first_name} ${member.last_name}`.trim() ||
              member.email ||
              member.id,
            email: member.email || undefined,
          })),
        );
        // POST /v1/projects/context after project create (multipart: project_id, contexts JSON, files[])
        // Matches curl: contexts=[{"name":"...","desc":"...","files":"0"}] + repeated files fields
        const { contextsPayload, allFiles } = createContextsRequest;
        if (contextsPayload.length > 0 && allFiles.length > 0) {
          try {
            await createBatchContexts({
              project_id: res.project_id,
              contexts: contextsPayload,
              files: allFiles,
            });
          } catch (ctxErr) {
            // Context upload was blocked by guardrails — roll back the project so
            // the user does not end up with a half-created project in the system.
            try {
              await deleteProject(res.project_id);
              removeProject(res.project_id);
            } catch {
              // best-effort rollback; log but don't mask the real error
              console.error(
                "[ProjectConfigurationTabs] Rollback DELETE /v1/projects failed after context block",
              );
            }
            // Re-throw so the outer catch fires setSaveError instead of success events
            throw ctxErr;
          }
        }

        pendingAttachmentsRef.current = [];
        setContextData((prev) => ({ ...prev, attachments: [] }));
        refreshProjects();
        onSave?.(res.project_id);
        onClose?.();
        window.dispatchEvent(
          new CustomEvent("project-saved", {
            detail: {
              projectId: res.project_id,
              projectName: finalProjectName,
            },
          }),
        );
        window.dispatchEvent(
          new CustomEvent("project-saved-send-to-chat", {
            detail: {
              message: tProject("configurationTabs?.messages?.projectSaved"),
              ihMessage: tProject("configurationTabs?.messages?.projectSavedWithName",
                { name: finalProjectName },
              ),
              chatSessionId,
            },
          }),
        );
      }
    } catch (err) {
      setSaveError(getApiErrorMessage(err, tProject));
      console.error("[ProjectConfigurationTabs] Failed to save project", err);
    } finally {
      setIsSaving(false);
    }
    resetActivityLogState();
  };

  const handleCloseClick = () => {
    // Use onCancel if provided (distinguishes user-cancel from programmatic close after save).
    // Fall back to onClose for backwards compatibility.
    (onCancel ?? onClose)?.();
    // Only emit the "no changes" chat message if the user actually opened the
    // panel without saving anything (i.e. there is a known baseline and it
    // matches the current state).  If the baseline is absent (new-project
    // flow) or if changes were made, close silently.
    if (editBaselineRef.current !== null) {
      const currentContexts = contextData.contexts ?? [];
      const currentSnapshot = JSON.stringify({
        projectName: projectName.trim(),
        projectType: projectType.trim(),
        description: description.trim(),
        startDate,
        endDate,
        client: (contextData.client ?? "").trim(),
        industry: (contextData.industry ?? "").trim(),
        contexts: serializeContexts(currentContexts),
      });
      const baselineObj = (() => {
        try {
          return JSON.parse(editBaselineRef.current) as Record<string, unknown>;
        } catch {
          return null;
        }
      })();
      const baselinePartial = baselineObj
        ? JSON.stringify({
            projectName: baselineObj.projectName,
            projectType: baselineObj.projectType,
            description: baselineObj.description,
            startDate: baselineObj.startDate,
            endDate: baselineObj.endDate,
            client: baselineObj.client,
            industry: baselineObj.industry,
            contexts: baselineObj.contexts,
          })
        : null;
      if (baselinePartial && currentSnapshot === baselinePartial) {
        // Truly no changes — emit the informational message.
        emitCustomChatMessage(tProject("configurationTabs?.messages?.noChangesMade"), {
          addToChat: true,
        });
      }
    }
    resetActivityLogState();
  };

  const focusProjectNameInput = useCallback(() => {
    // Input is rendered in the General tab and identified by id in ProjectGeneral.
    requestAnimationFrame(() => {
      const input = document.getElementById(
        "project-name",
      ) as HTMLInputElement | null;
      input?.focus();
      input?.select();
    });
  }, []);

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

  const KEYBOARD_STEP_PX = 10;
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

  const duplicateContinueAction: DuplicateProjectContinueAction = isEditMode
    ? "saveAs"
    : "createAs";

  return (
    <div
      ref={containerRef}
      className={`bg-[var(--color-bg-white)] border-x border-b border-[var(--color-border-default)] flex flex-col relative ${className}`}
      style={{
        height: `${heightPx}px`,
        maxHeight: "75vh",
      }}
    >
      {/* Drag Handle */}
      <div
        className="border-t-1 border-t-[var(--color-primary)] cursor-n-resize hover:border-t-opacity-80 transition-all shrink-0"
        style={{ height: "1px" }}
        onPointerDown={handleDragStart}
        onKeyDown={handleKeyDown}
        role="separator"
        aria-label={tProject("configurationTabs?.aria?.resizePanel")}
        tabIndex={0}
      />

      {/* Header Section */}
      <div className="flex justify-between items-center px-4 py-3 border-b border-[var(--color-border-default)] bg-bg-default shrink-0 border-t-2 border-t-[var(--color-primary)] rounded-t-md">
        <div className="flex items-center gap-2 text-[color:var(--color-text-primary)] text-base font-medium font-['Graphik'] leading-4">
          <img
            src={saveIcon}
            alt=""
            aria-hidden
            className="project-config-icon w-5 h-5"
          />
          <span>
            {isEditMode
              ? tProject("configurationTabs?.header?.projectDetails")
              : tProject("configurationTabs?.header?.createProject")}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={loadingProject || isSaving}
            aria-label={
              isEditMode
                ? tProject("configurationTabs?.aria?.updateProject")
                : tProject("configurationTabs?.aria?.saveProject")
            }
            className="w-8 h-8 flex items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-muted)] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <MdCheck
              className={`w-4 h-4 ${isSaving ? "animate-pulse" : ""}`}
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={handleCloseClick}
            disabled={isSaving}
            aria-label={tProject("configurationTabs?.aria?.close")}
            className="w-8 h-8 flex items-center justify-center rounded-full border border-[var(--color-border-default)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-muted)] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <img
              src={closeIcon}
              alt=""
              aria-hidden
              className="project-config-icon w-3.5 h-3.5"
            />
          </button>
        </div>
      </div>
      {saveError && (
        <div className="px-4 py-2 text-xs text-[var(--color-danger)] border-b border-[var(--color-border-default)] whitespace-pre-line">
          {saveError}
        </div>
      )}

      {/* Body Section */}
      <div className="flex flex-1 overflow-hidden min-h-0">
        {/* Left Side - Vertical Tabs (Same as StepTabs) */}
        <div className="flex flex-col relative flex-shrink-0 w-48 border-r border-[var(--color-border-default)] h-full overflow-hidden">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (!tab.disabled) {
                    userSelectedTabRef.current = true;
                    setActiveTab(tab.id);
                  }
                }}
                disabled={tab.disabled}
                className={`w-48 h-12 flex-shrink-0 relative flex items-center justify-between pl-4 pr-3 bg-transparent border-0 text-sm text-left transition-colors duration-200 focus:outline-none ${
                  tab.disabled
                    ? "opacity-40 cursor-not-allowed text-[color:var(--color-text-secondary)]"
                    : isActive
                      ? "!bg-[var(--color-bg-muted)] z-10 hover:bg-[var(--color-bg-muted)]"
                      : "text-text-secondary font-normal hover:bg-bg-muted focus-visible:bg-bg-muted active:bg-bg-muted"
                }`}
                aria-pressed={isActive}
                aria-label={tProject("configurationTabs?.aria?.tab", {
                  tab: getTabLabel(tab.key),
                })}
              >
                {isActive ? (
                  <div className="justify-start text-[color:var(--color-text-primary)] text-sm font-medium font-['Graphik'] leading-6">
                    {getTabLabel(tab.key)}
                  </div>
                ) : (
                  <span className="truncate">{getTabLabel(tab.key)}</span>
                )}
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

        {/* Right Side - Dynamic Content Area */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="project-config-scroll flex-1 pt-3 pb-6 px-6">
            {activeTab === "general" && (
              <ProjectGeneral
                projectName={projectName}
                projectType={projectType}
                description={description}
                startDate={startDate}
                endDate={endDate}
                client={contextData.client}
                industry={contextData.industry}
                githubRepoLink={githubRepoLink}
                branchName={branchName}
                patToken={patToken}
                projectTypeOptions={projectTypeOptions}
                clientOptions={clientOptions}
                industryOptions={industryOptions}
                errors={generalErrors}
                onProjectNameChange={(v) => {
                  setProjectName(v);
                  setGeneralErrors((e) => ({ ...e, projectName: undefined }));
                }}
                onProjectTypeChange={(v) => setProjectType(v)}
                onDescriptionChange={(v) => {
                  setDescription(v);
                  setGeneralErrors((e) => ({ ...e, description: undefined }));
                }}
                onStartDateChange={(v) => {
                  setStartDate(v);
                  setGeneralErrors((e) => ({ ...e, startDate: undefined }));
                }}
                onEndDateChange={(v) => {
                  setEndDate(v);
                  setGeneralErrors((e) => ({ ...e, endDate: undefined }));
                }}
                onClientChange={(v) =>
                  setContextData((prev) => ({
                    ...prev,
                    client: v,
                  }))
                }
                onIndustryChange={(v) =>
                  setContextData((prev) => ({
                    ...prev,
                    industry: v,
                  }))
                }
                onGithubRepoLinkChange={(v) => setGithubRepoLink(v)}
                onBranchNameChange={(v) => setBranchName(v)}
                onPatTokenChange={(v) => setPatToken(v)}
              />
            )}
            <div
              className={activeTab === "context" ? "" : "hidden"}
              aria-hidden={activeTab !== "context"}
            >
              <ProjectContext
                key={existingProjectId ?? "new"}
                data={contextData}
                onChange={handleContextChange}
                showClientIndustry={false}
                existingProjectId={existingProjectId}
                openAddContextNonce={openAddContextNonce}
                openEditContextNonce={openEditContextNonce}
                openEditContextId={openEditContextId ?? undefined}
                openEditContextTitle={openEditContextTitle ?? undefined}
                onEditContextOpened={() => {
                  pendingContextActionRef.current = false;
                }}
               refreshDataNonce={contextRefreshNonce}
              />
            </div>
            {activeTab === "team-members" && (
              <ProjectTeamMembers
                teamMembers={teamMembers}
                onTeamMembersChange={setTeamMembers}
              />
            )}
            {activeTab === "properties" && (
              <ProjectProperties
                data={propertiesData}
                onChange={(partial) =>
                  setPropertiesData((prev) => ({ ...prev, ...partial }))
                }
                modelOptions={modelOptions}
                agentSelectionPolicyOptions={agentSelectionPolicyOptions}
              />
            )}
            {activeTab === "activity-log" && (
              <ProjectActivityLog
                projectId={existingProjectId}
                projectName={projectName}
                isEmpty={!isEditMode}
                showTitle={true}
              />
            )}
          </div>
        </div>
      </div>

      <DuplicateProjectNameDialog
        isOpen={showDuplicateModal}
        enteredName={duplicateEnteredName}
        suggestedName={duplicateSuggestedName}
        continueAction={duplicateContinueAction}
        onEditName={() => {
          duplicateNameResolveRef.current?.(false);
          setShowDuplicateModal(false);
          setActiveTab("general");
          focusProjectNameInput();
        }}
        onContinue={() => {
          duplicateNameResolveRef.current?.(true);
          setShowDuplicateModal(false);
        }}
      />

      {/* Loading Overlay */}
      {isSaving && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/20 bg-bg-default rounded-md z-50">
          <SaveLoader
            text={
              isEditMode
                ? tProject("configurationTabs?.saving?.updatingProject")
                : tProject("configurationTabs?.saving?.savingProject")
            }
          />
        </div>
      )}
    </div>
  );
};

export default ProjectConfigurationTabs;
