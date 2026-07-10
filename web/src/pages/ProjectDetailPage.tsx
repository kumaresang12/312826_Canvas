import {
  Dropdown,
  EllipseLoader,
  IconButton,
  Toast,
  Typography,
  type DropdownOption,
} from "@reinvention-ai/canvas-core";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { MdClose } from "react-icons/md";
import { RiAttachment2 } from "react-icons/ri";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import type {
  GetProjectResponse,
  GetProjectTeamMember,
  ProjectChatSessionInfo,
  ProjectIndustryOption,
  ProjectTypeOption,
  UpdateProjectRequest,
} from "../api/session-api";
import {
  fetchGetArchiveProjects,
  fetchListProjects,
  useDeleteProject,
  useGetArchivedProjectDetail,
  useGetProject,
  useGetProjectClients,
  useGetProjectIndustries,
  useGetProjectTypes,
  useCreateBatchContexts,
  useListFavorites,
  useUpdateProject,
  useEditProjectContext,
} from '../api/session-api';
import ProjectDeleteConfirmationDialog from '../components/ProjectDeleteConfirmationDialog';
import DuplicateProjectNameDialog from '../components/DuplicateProjectNameDialog';
import AppTooltip from '../components/AppTooltip';
import ProjectTeamMembers from '../components/project-configuration/ProjectTeamMembers';
import type { TeamMember } from '../components/TeamMembersManager';
import { MAX_CONTEXT_ITEMS_PER_PROJECT } from '../constants/projectLimits';
import { useAuth } from '../auth/hooks/useAuth';
import { useFavoriteActions } from '../hooks/useFavoriteActions';
import { useProjectDeleteConfirmation } from '../hooks/useProjectDeleteConfirmation';
import { useProjectRestore } from '../hooks/useProjectRestore';
import BookmarkCheckIcon from '../icons/bookmark-check.svg';
import BookmarkIcon from '../icons/bookmark.svg';
import ChevronDownIcon from '../icons/chevron-down.svg';
import CopyIcon from '../icons/copy.svg';
import DotsVerticalIcon from '../icons/dots-vertical.svg';
import EditIcon from '../icons/edit-icon.svg';
import FolderOpenIcon from '../icons/folder-green.svg';
import { ROUTE_PATHS } from '../router/paths';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';
import { syncDeletionSuccess } from '../utils/deletionWorkflow';
import { MAX_UPLOAD_FILES, validateFiles } from '../utils/validation';
import ProjectActivityLog from '@/components/project-configuration/ProjectActivityLog';
import { useCanvasSessionStore } from '@/stores';
import FolderIcon from '../icons/folder.svg';
interface AddContextFormData {
  title: string;
  description: string;
  attachment: File | null;
  files: File[];
  existingAttachmentLabels: string[];
  /** Full attachment objects (with document_id) for existing server-side documents */
  existingAttachments: ContextAttachment[];
}

/** Shared input border style: thin light-grey border, rounded corners, matches reference design */
const INPUT_STYLE =
  "w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 py-2 text-[15px] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";

/** Minimum time the update overlay stays visible so the spinner is not a flash. */
const MIN_PROJECT_UPDATE_LOADING_MS = 2000;
interface ContextAttachment {
  filename: string;
  document_id?: string;
  size?: number;
  displayLabel?: string;
}
interface ContextItem {
  id: string;
  title: string;
  date: string;
  description: string;
  attachment: string | null;
  /** Original context_id (UUID) from server */
  context_id?: string;
  /** Original values for change detection */
  original?: {
    title: string;
    description: string;
  };
  /** Attachment metadata with document_ids */
  attachments?: ContextAttachment[];
  /** Files staged during edit mode; persisted only when Save is clicked */
  pendingFiles?: File[];
  /** document_list payload for edit API; set when context files/metadata change in edit mode */
  pendingDocumentList?: Array<{ filename: string; document_id?: string }>;
}

function cloneContextItems(items: ContextItem[]): ContextItem[] {
  return items.map((item) => ({
    ...item,
    original: item.original ? { ...item.original } : undefined,
    attachments: item.attachments
      ? item.attachments.map((att) => ({ ...att }))
      : undefined,
    pendingFiles: item.pendingFiles ? [...item.pendingFiles] : undefined,
    pendingDocumentList: item.pendingDocumentList
      ? item.pendingDocumentList.map((doc) => ({ ...doc }))
      : undefined,
  }));
}

function contextItemsHaveChanges(
  current: ContextItem[],
  baseline: ContextItem[],
): boolean {
  if (current.length !== baseline.length) return true;
  const baselineById = new Map(baseline.map((item) => [item.id, item]));
  return current.some((item) => {
    const base = baselineById.get(item.id);
    if (!base) return true;
    return (
      item.title !== base.title ||
      item.description !== base.description ||
      item.attachment !== base.attachment ||
      (item.pendingFiles?.length ?? 0) > 0
    );
  });
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${Math.round((bytes / (1024 * 1024)) * 10) / 10}MB`;
  }
  if (bytes >= 1024) {
    return `${Math.round(bytes / 1024)}KB`;
  }
  return `${bytes}B`;
}

function attachmentsToContextItems(
  attachments: Array<Record<string, unknown> | string> | undefined,
): ContextItem[] {
  if (!attachments || attachments.length === 0) return [];

  return attachments.map((att, index) => {
    if (typeof att === "string") {
      return {
        id: `context-att-${index}-${att}`,
        title: att,
        date: "—",
        description: "",
        attachment: att,
      };
    }
    const name = (att.filename ??
      att.name ??
      att.file_name ??
      "Document") as string;
    const size = att.size != null ? formatFileSize(Number(att.size)) : "—";
    const attachmentLabel = `${name} (${size})`;
    const uploadedAt = att.uploaded_at ?? att.last_modified;
    const dateStr =
      typeof uploadedAt === "string"
        ? (() => {
            try {
              const d = new Date(uploadedAt);
              return d.toLocaleDateString("en-US", {
                month: "short",
                day: "2-digit",
              });
            } catch {
              return "—";
            }
          })()
        : "—";
    const dot = name.lastIndexOf(".");
    const title = dot > 0 ? name.slice(0, dot) : name;

    return {
      id: `context-att-${index}-${(att.object_path ?? name) as string}`,
      title,
      date: dateStr,
      description: "",
      attachment: attachmentLabel,
    };
  });
}

function normalizeProjectContextList(
  context: GetProjectResponse["context"],
): Record<string, unknown>[] {
  if (context == null) return [];
  const arr: unknown[] = Array.isArray(context) ? context : [context];
  const out: Record<string, unknown>[] = [];
  for (const c of arr) {
    if (c != null && typeof c === "object" && !Array.isArray(c)) {
      out.push(c as Record<string, unknown>);
    }
  }
  return out;
}

function formatContextEntityDate(value: unknown): string {
  if (typeof value !== "string") return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
  } catch {
    return "—";
  }
}

function attachmentEntryToDisplayLabel(entry: unknown): string {
  if (typeof entry === "string") return entry.trim() || "Attachment";
  if (!entry || typeof entry !== "object") return "Attachment";
  const o = entry as Record<string, unknown>;
  // Backend stores filename as `canvas_filename`; fall back to generic keys
  const filename = o.canvas_filename ?? o.filename ?? o.name ?? o.file_name;
  if (typeof filename === "string" && filename) {
    const size =
      o.file_size != null ? formatFileSize(Number(o.file_size)) : null;
    return size ? `${filename} (${size})` : filename;
  }
  const path =
    o.em_minio_path ?? o.canvas_minio_path ?? o.minio_path ?? o.object_path;
  if (typeof path === "string" && path) {
    const base = path.split("/").pop() ?? path;
    return base || "Attachment";
  }
  // Backend stores document_id as `em_document_id`
  const docId = o.em_document_id ?? o.document_id;
  if (typeof docId === "string" && docId) return docId;
  return "Attachment";
}

/**
 * Map API `context` (project context entities or UI payload shape) to overview tiles.
 */
function projectContextToContextItems(api: GetProjectResponse): ContextItem[] {
  const list = normalizeProjectContextList(api.context);
  return list.map((c, index) => {
    const titleRaw = (c.context_title ??
      c.title ??
      c.name ??
      c.contextTitle) as string | undefined;
    const descRaw = (c.context_description ??
      c.description ??
      c.desc ??
      c.contextDescription) as string | undefined;
    const updated = c.updated_at ?? c.updatedAt ?? c.created_at ?? c.createdAt;
    const dateStr = formatContextEntityDate(updated);
    const rawAtts = c.attachments;
    let attachment: string | null = null;
    const attachments: ContextAttachment[] = [];

    if (Array.isArray(rawAtts) && rawAtts.length > 0) {
      attachment = rawAtts
        .map(attachmentEntryToDisplayLabel)
        .filter(Boolean)
        .join(", ");
      // Extract attachment metadata with document_ids
      rawAtts.forEach((att) => {
        if (typeof att === "object" && att != null) {
          // Backend stores as canvas_filename / em_document_id
          const explicitFilename = String(
            att.canvas_filename ??
              att.filename ??
              att.name ??
              att.file_name ??
              "",
          ).trim();
          // Fallback: extract filename from any minio path when canvas_filename is missing
          const minioPath = String(
            att.em_minio_path ??
              att.canvas_minio_path ??
              att.minio_path ??
              att.object_path ??
              "",
          ).trim();
          const filename =
            explicitFilename ||
            (minioPath ? (minioPath.split("/").pop() ?? "") : "");
          const document_id =
            String(
              att.em_document_id ?? att.document_id ?? att.documentId ?? "",
            ).trim() || undefined;
          const size =
            typeof att.file_size === "number"
              ? att.file_size
              : typeof att.size === "number"
                ? att.size
                : undefined;
          if (filename) {
            attachments.push({
              filename,
              document_id,
              size,
              displayLabel: attachmentEntryToDisplayLabel(att),
            });
          }
        }
      });
    }

    const idBase = c.context_id ?? c.contextId ?? c.id ?? index;
    const contextId = String(idBase);
    const title = (titleRaw ?? "").trim() || `Context ${index + 1}`;
    const description = (descRaw ?? "").trim();
    return {
      id: `context-entity-${contextId}`,
      title,
      date: dateStr,
      description,
      attachment: attachment || null,
      context_id: contextId,
      original: {
        title,
        description,
      },
      attachments,
    };
  });
}

/** Overview: prefer structured `context` from GET project; fall back to flat `attachments`. */
function contextItemsFromProject(api: GetProjectResponse): ContextItem[] {
  const fromContext = projectContextToContextItems(api);
  if (fromContext.length > 0) return fromContext;
  return attachmentsToContextItems(api.attachments);
}

function toProjectTypeDropdownOption(
  option: ProjectTypeOption,
  index: number,
): DropdownOption | null {
  if (typeof option === "string") {
    const value = option.trim();
    if (!value) return null;
    return {
      id: `project-type-${index}-${value.toLowerCase().replace(/\s+/g, "-")}`,
      label: value,
      value,
    };
  }

  const rawValue =
    option.value ??
    option.label ??
    option.project_type ??
    option.name ??
    option.key ??
    "";
  const value = String(rawValue).trim();
  if (!value) return null;

  const rawId = option.id ?? option.key ?? value;
  return {
    id: String(rawId),
    label: String(option.label ?? value),
    value,
  };
}

function normalizeProjectTypeDropdownOptions(
  options: ProjectTypeOption[],
): DropdownOption[] {
  const out: DropdownOption[] = [];
  const seen = new Set<string>();

  options.forEach((option, index) => {
    const mapped = toProjectTypeDropdownOption(option, index);
    if (!mapped) return;
    const key = mapped.value.trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(mapped);
  });

  return out;
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <img
      src={ChevronDownIcon}
      alt=""
      className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
    />
  );
}

interface AddContextDocumentInputProps {
  file: File | null;
  files: File[];
  existingFileCount?: number;
  onFileChange: (file: File | null) => void;
  onFilesChange: (files: File[]) => void;
  multiple?: boolean;
  hasError?: boolean;
}

function AddContextDocumentInput({
  file,
  files,
  existingFileCount = 0,
  onFileChange,
  onFilesChange,
  multiple = false,
  hasError = false,
}: AddContextDocumentInputProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = useCallback(
    (selectedFiles: File[]) => {
      if (selectedFiles.length === 0) return;

      if (multiple) {
        const uniqueSelected = selectedFiles.filter(
          (f) => !files.some((e) => e.name === f.name),
        );
        const totalCount =
          existingFileCount + files.length + uniqueSelected.length;
        if (totalCount > MAX_UPLOAD_FILES) {
          setError(
            `Maximum ${MAX_UPLOAD_FILES} files allowed. You selected ${totalCount} file${
              totalCount > 1 ? "s" : ""
            }.`,
          );
          return;
        }

        const validation = validateFiles(files, uniqueSelected);
        if (!validation.valid) {
          setError(validation.errors.join(" "));
          return;
        }
        setError("");
        // Additive: append new files, skip exact-name duplicates already pending
        onFilesChange([...files, ...uniqueSelected]);
      } else {
        const validation = validateFiles([], [selectedFiles[0]]);
        if (!validation.valid) {
          setError(validation.errors.join(" "));
          return;
        }
        setError("");
        onFileChange(selectedFiles[0]);
      }
    },
    [onFileChange, onFilesChange, multiple, files],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const items = e.dataTransfer?.files;
      if (items?.length) handleSelect(Array.from(items));
    },
    [handleSelect],
  );

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.ppt,.pptx,.xls,.xlsx"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length) handleSelect(list);
          e.target.value = "";
        }}
      />
      {/* Chips for already-selected files */}
      {multiple && files.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {files.map((f, idx) => (
            <div
              key={`${f.name}-${idx}`}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
            >
              <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
              <AppTooltip
                content={`${f.name} (${formatFileSize(f.size)})`}
                multiline
              >
                <Typography variant="body-sm" as="span">
                  {`${f.name} (${formatFileSize(f.size)})`}
                </Typography>
              </AppTooltip>
              <IconButton
                icon={MdClose}
                aria-label="Remove document"
                size="xs"
                variant="minimal"
                shape="rounded"
                className="ml-1 text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
                onClick={(e) => {
                  e.stopPropagation();
                  onFilesChange(files.filter((_, i) => i !== idx));
                }}
              />
            </div>
          ))}
        </div>
      )}
      {!multiple && file && (
        <div className="mb-2 flex flex-wrap gap-2">
          <div className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1">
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
              aria-label="Remove document"
              size="xs"
              variant="minimal"
              shape="rounded"
              className="ml-1 text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
              onClick={(e) => {
                e.stopPropagation();
                onFileChange(null);
              }}
            />
          </div>
        </div>
      )}
      {/* Drop zone — always visible so the user can keep adding/replacing files */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDrop={handleDrop}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.dataTransfer.types.includes("Files")) {
            e.dataTransfer.dropEffect = "copy";
            setIsDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragOver(false);
        }}
        className={`w-full h-[69px] min-h-[69px] rounded-lg border border-dashed flex items-center justify-center text-center text-sm text-[color:var(--color-text-secondary)] cursor-pointer transition-colors ${
          isDragOver
            ? "border-primary bg-[var(--color-bg-hover-light)]"
            : hasError
              ? "border-[var(--color-danger)] bg-[var(--color-bg-muted)]"
              : "border-[var(--color-border-default)] bg-[var(--color-bg-muted)]"
        }`}
        aria-label="Drag and drop document or click to browse"
      >
        Drag and Drop / Browse
      </div>
      {error && (
        <p className="text-[12px] text-[color:var(--color-danger)] mt-1">
          {error}
        </p>
      )}
    </>
  );
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  } catch {
    return "";
  }
}

function getInitials(firstName: string, lastName: string): string {
  const first = firstName?.charAt(0)?.toUpperCase() || "";
  const last = lastName?.charAt(0)?.toUpperCase() || "";
  return first + last;
}

const VALID_PROJECT_ROLES = new Set(['owner', 'editor', 'member']);

function normalizeProjectRole(value: unknown): TeamMember['role'] {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  if (!VALID_PROJECT_ROLES.has(normalized)) return undefined;
  return normalized;
}

function apiTeamMembersToTeamMemberFormat(
  members: GetProjectTeamMember[] | undefined,
): TeamMember[] {
  if (!members || members.length === 0) return [];
  return members.map((m) => {
    const firstName = m.first_name ?? '';
    const lastName = m.last_name ?? '';
    const name = [firstName, lastName].filter(Boolean).join(' ') || 'Unknown';
    const email = m.email?.trim() || undefined;
    const role = normalizeProjectRole(m.role);
    const memberId = (m.id ?? m.user_id ?? '').trim();
    return {
      id: memberId,
      first_name: firstName,
      last_name: lastName,
      name,
      email: email,
      role,
    };
  });
}

function apiProjectToDisplay(api: GetProjectResponse) {
  const resolvedIndustry = normalizeIndustry(api.industry);
  const teamMembers =
    api.team_members?.map((m) => ({
      id: m.id ?? m.user_id ?? "",
      initials: getInitials(m.first_name ?? "", m.last_name ?? ""),
      name: [m.first_name, m.last_name].filter(Boolean).join(" ") || "Unknown",
      email: m.email ?? "",
    })) ?? [];
  const createdFormatted = api.created_at
    ? new Date(api.created_at).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
  return {
    id: api.project_id,
    title: api.project_name ?? "",
    projectType: api.project_type ?? "",
    description: api.description ?? "",
    associatedEntity: api.client ?? "",
    date: formatDate(api.project_end_date ?? api.created_at),
    createdFormatted,
    teamMembers,
    industry: resolvedIndustry,
    projectStartDate: api.project_start_date,
    projectEndDate: api.project_end_date,
    // Forward the OPA-derived capability flags so the details page can
    // disable affordances that the caller's project role would not be
    // permitted to use (e.g. Archive is owner-only; Edit is owner/editor).
    permissions: api.permissions ?? null,
    githubRepoLink: api.external_config?.itsm?.github_url ?? "",
    branchName: api.external_config?.itsm?.github_branch ?? "",
    hasPatToken: Boolean(api.external_config?.itsm?.has_github_token),
    patToken: "",
  };
}

function normalizeIndustry(value: GetProjectResponse["industry"]): string {
  if (typeof value === "string") {
    return value.trim();
  }

  if (!Array.isArray(value)) {
    return "";
  }

  for (const industry of value) {
    const nextIndustry = (industry ?? "").trim();
    if (nextIndustry) {
      return nextIndustry;
    }
  }

  return "";
}

function teamMembersToProjectDisplay(members: TeamMember[]) {
  return members.map((member) => ({
    id: member.id ?? "",
    initials: getInitials(member.first_name ?? "", member.last_name ?? ""),
    name:
      [member.first_name, member.last_name].filter(Boolean).join(" ") ||
      member.name ||
      "Unknown",
    email: member.email ?? "",
  }));
}

function cloneTeamMembers(members: TeamMember[]): TeamMember[] {
  return members.map((member) => ({ ...member }));
}

function normalizeEditText(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function normalizeEditDate(value: string | null | undefined): string {
  return value ? String(value).slice(0, 10) : "";
}

function isItsmProjectType(value: string | null | undefined): boolean {
  return (value ?? "").trim().toUpperCase() === "ITSM";
}

function normalizeProjectNameForComparison(
  value: string | null | undefined,
): string {
  return (value ?? "").trim().toLowerCase();
}

function buildUniqueProjectName(
  baseName: string,
  takenNames: string[],
): string {
  const base = baseName.trim();
  const normalizedTaken = new Set(
    takenNames.map((name) => normalizeProjectNameForComparison(name)),
  );
  if (!normalizedTaken.has(normalizeProjectNameForComparison(base))) {
    return base;
  }

  let suffix = 1;
  let candidate = `${base}_${suffix}`;
  while (normalizedTaken.has(normalizeProjectNameForComparison(candidate))) {
    suffix += 1;
    candidate = `${base}_${suffix}`;
  }
  return candidate;
}

function normalizeTeamMembersForComparison(members: TeamMember[]): string[] {
  return members
    .map((member) => {
      const normalizedId = (member.id ?? "").trim().toLowerCase();
      const normalizedFirstName = (member.first_name ?? "").trim();
      const normalizedLastName = (member.last_name ?? "").trim();
      const normalizedRole = (member.role ?? "").trim();
      const normalizedEmail = (member.email ?? "").trim().toLowerCase();
      return [
        normalizedId,
        normalizedFirstName,
        normalizedLastName,
        normalizedRole,
        normalizedEmail,
      ].join("|");
    })
    .sort();
}

function areTeamMembersEquivalent(
  left: TeamMember[],
  right: TeamMember[],
): boolean {
  const normalizedLeft = normalizeTeamMembersForComparison(left);
  const normalizedRight = normalizeTeamMembersForComparison(right);
  if (normalizedLeft.length !== normalizedRight.length) {
    return false;
  }
  return normalizedLeft.every(
    (value, index) => value === normalizedRight[index],
  );
}

interface GeneralEditForm {
  title: string;
  projectType: string;
  industry: string;
  description: string;
  associatedEntity: string;
  projectStartDate: string;
  projectEndDate: string;
  githubRepoLink?: string;
  branchName?: string;
  patToken?: string;
}

interface ProjectDetailLocationState {
  shouldEditOnLoad?: boolean;
  restoreToast?: { title: string; variant: "success" | "error" | "info" };
}

export default function ProjectDetailPage() {
  const { t } = useTranslation("status");
  const { t: tDialog } = useTranslation("dialogs");
  const { t: tProject } = useTranslation("project");
  const { projectId } = useParams<{ projectId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const getProject = useGetProject();
  const getArchivedProjectDetail = useGetArchivedProjectDetail();
  const updateProject = useUpdateProject();
  const archiveProject = useDeleteProject();
  const getProjectClients = useGetProjectClients();
  const getProjectIndustries = useGetProjectIndustries();
  const getProjectTypes = useGetProjectTypes();
  const listFavorites = useListFavorites();
  const createBatchContexts = useCreateBatchContexts();
  const editProjectContext = useEditProjectContext();
  const { isRestoringProject, restoreProjectById } = useProjectRestore();
  const { user } = useAuth();
  const {
    favoritedProjectIds,
    favoritedChatSessionIds,
    hydrateFavorites,
    toggleFavorite,
  } = useFavoriteActions();
  const markProjectUpdated = useEntitySyncStore((s) => s.markProjectUpdated);

  const [project, setProject] = useState<ReturnType<
    typeof apiProjectToDisplay
  > | null>(null);
  const [chatSessions, setChatSessions] = useState<ProjectChatSessionInfo[]>(
    [],
  );
  const [clientOptions, setClientOptions] = useState<
    { client_id: number; client_name: string }[]
  >([]);
  const [projectTypeOptions, setProjectTypeOptions] = useState<
    DropdownOption[]
  >([]);
  const [_industryOptions, setIndustryOptions] = useState<
    ProjectIndustryOption[]
  >([]);
  const [contextItems, setContextItems] = useState<ContextItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isAddContextModalOpen, setIsAddContextModalOpen] = useState(false);
  const [addContextForm, setAddContextForm] = useState<AddContextFormData>({
    title: "",
    description: "",
    attachment: null,
    files: [],
    existingAttachmentLabels: [],
    existingAttachments: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isProjectFavorite = favoritedProjectIds.has(projectId ?? "");
  const [favoriteToast, setFavoriteToast] = useState<{
    title: string;
    variant: "success" | "error" | "info";
  } | null>(null);
  const lastProjectUpdate = useEntitySyncStore((s) => s.lastProjectUpdate);
  const lastChatUpdate = useEntitySyncStore((s) => s.lastChatUpdate);

  const [activeTab, setActiveTab] = useState<"overview" | "chat-sessions">(
    "overview",
  );
  const [isGeneralEditing, setIsGeneralEditing] = useState(false);
  const [editForm, setEditForm] = useState<GeneralEditForm>({
    title: "",
    projectType: "",
    industry: "",
    description: "",
    associatedEntity: "",
    projectStartDate: "",
    projectEndDate: "",
    githubRepoLink: "",
    branchName: "",
    patToken: "",
  });
  const [expandedSections, setExpandedSections] = useState<
    Record<string, boolean>
  >({
    general: true,
    context: true,
    "team-members": true,
    policies: true,
    "activity-log": true,
  });
  const [contextToggles, setContextToggles] = useState<Record<string, boolean>>(
    {
      "project-description": false,
      "project-overview": false,
      "compliance-guidelines": false,
    },
  );
  const [editingContextId, setEditingContextId] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activityLogRefreshKey, setActivityLogRefreshKey] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [contextFormErrors, setContextFormErrors] = useState<{
    name?: string;
    file?: string;
  }>({});

  const hasAnyAddContextFormValue = useMemo(() => {
    return (
      addContextForm.title.trim().length > 0 ||
      addContextForm.description.trim().length > 0 ||
      addContextForm.files.length > 0 ||
      addContextForm.attachment !== null
    );
  }, [addContextForm]);

  const isAddContextActionDisabled =
    isSaving || (!editingContextId && !hasAnyAddContextFormValue);
  const [activeProjectNameEntries, setActiveProjectNameEntries] = useState<
    { id: string; name: string }[]
  >([]);
  const [archivedProjectNames, setArchivedProjectNames] = useState<string[]>(
    [],
  );
  const [showDuplicateNameModal, setShowDuplicateNameModal] = useState(false);
  const [duplicateEnteredName, setDuplicateEnteredName] = useState("");
  const [duplicateSuggestedName, setDuplicateSuggestedName] = useState("");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const contextTilesRef = useRef<HTMLDivElement>(null);
  const projectNameInputRef = useRef<HTMLInputElement>(null);
  const duplicateNameResolveRef = useRef<((proceed: boolean) => void) | null>(
    null,
  );
  const editFormBaselineRef = useRef<GeneralEditForm | null>(null);
  const teamMembersBaselineRef = useRef<TeamMember[]>([]);
  const contextItemsBaselineRef = useRef<ContextItem[] | null>(null);
  const contextTogglesBaselineRef = useRef<Record<string, boolean> | null>(
    null,
  );
  const hasAppliedEditOnLoadRef = useRef(false);
  const isReadOnlyArchive = location.pathname.includes("/archive/");
  const locationState = (
    location as unknown as { state?: ProjectDetailLocationState | null }
  ).state;
  const isCurrentUserProjectOwner = useMemo(() => {
    const currentUserId = (user?.id ?? "").trim();
    if (!currentUserId) return false;
    return teamMembers.some(
      (member) =>
        (member.id ?? '').trim() === currentUserId &&
        normalizeProjectRole(member.role) === 'owner'
    );
  }, [teamMembers, user?.id]);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);

  const closeAddContextModal = useCallback(() => {
    setIsAddContextModalOpen(false);
    setEditingContextId(null);
    setAddContextForm({
      title: "",
      description: "",
      attachment: null,
      files: [],
      existingAttachmentLabels: [],
      existingAttachments: [],
    });
    setSaveError(null);
    setContextFormErrors({});
  }, []);

  /**
   * Sync overview + chat sessions + team + context tiles from GET /v1/projects/{id} payload.
   * Optional team override keeps recent member edits visible if GET is briefly stale.
   */
  const applyProjectApiToDetailState = useCallback(
    (api: GetProjectResponse, teamOverride?: TeamMember[]) => {
      const resolvedTeamMembers =
        teamOverride ?? apiTeamMembersToTeamMemberFormat(api.team_members);
      const nextProject = apiProjectToDisplay(api);
      if (teamOverride) {
        nextProject.teamMembers =
          teamMembersToProjectDisplay(resolvedTeamMembers);
      }
      setProject(nextProject);
      const pid = api?.project_id ?? "";
      const incoming: {
        user_id: string;
        role?: string;
        name?: string;
        email?: string;
      }[] = (api?.team_members ?? []).reduce(
        (acc, member) => {
          const user_id = (member.user_id ?? member.id ?? "").trim();
          if (!user_id) return acc;
          const first = (member.first_name ?? "").trim();
          const last = (member.last_name ?? "").trim();
          const name = [first, last].filter(Boolean).join(" ") || undefined;
          acc.push({
            user_id,
            role: member.role ?? undefined,
            name,
            email: member.email ?? undefined,
          });
          return acc;
        },
        [] as {
          user_id: string;
          role?: string;
          name?: string;
          email?: string;
        }[],
      );
      try {
        const existing =
          useCanvasSessionStore.getState().projectTeamMembers?.[pid] ?? null;
        const same =
          existing && JSON.stringify(existing) === JSON.stringify(incoming);
        if (!same) {
          useCanvasSessionStore.getState().setProjectTeamMembers(pid, incoming);
        }
      } catch (_err) {
        useCanvasSessionStore.getState().setProjectTeamMembers(pid, incoming);
      }
      setChatSessions(api.chat_sessions ?? []);
      const items = contextItemsFromProject(api);
      setContextItems(items);
      setTeamMembers(resolvedTeamMembers);
      setContextToggles((prev) => {
        const next = { ...prev };
        items.forEach((item) => {
          if (!(item.id in next)) next[item.id] = false;
        });
        return next;
      });
    },
    [],
  );

  const handleEditContext = useCallback((item: ContextItem) => {
    // Use full attachment objects (with document_id) if available; fall back to display string parsing
    const existingAtts: ContextAttachment[] =
      item.attachments && item.attachments.length > 0
        ? item.attachments
        : item.attachment
          ? item.attachment
              .split(",")
              .map((l) => ({ filename: l.trim(), displayLabel: l.trim() }))
              .filter((a) => a.filename)
          : [];
    const existingLabels = existingAtts.map(
      (att) => att.displayLabel ?? att.filename,
    );
    setAddContextForm({
      title: item.title,
      description: item.description,
      attachment: null,
      files: [],
      existingAttachmentLabels: existingLabels,
      existingAttachments: existingAtts,
    });
    setEditingContextId(item.id);
    setIsAddContextModalOpen(true);
    setSaveError(null);
  }, []);

  const _handleCopyContext = useCallback((item: ContextItem) => {
    const newItem: ContextItem = {
      ...item,
      id: `context-copy-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    };
    setContextItems((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      const insertIdx = idx >= 0 ? idx + 1 : prev.length;
      return [...prev.slice(0, insertIdx), newItem, ...prev.slice(insertIdx)];
    });
    setContextToggles((prev) => ({ ...prev, [newItem.id]: false }));
  }, []);

  useEffect(() => {
    if (!user) return;
    let isCancelled = false;

    Promise.all([fetchListProjects(), fetchGetArchiveProjects()])
      .then(([activeProjects, archivedProjects]) => {
        if (isCancelled) return;
        setActiveProjectNameEntries(
          activeProjects.all.map((item) => ({
            id: item.project_id,
            name: item.project_name,
          })),
        );
        setArchivedProjectNames(
          archivedProjects.map((item) => item.project_name),
        );
      })
      .catch((err) => {
        console.warn(
          "[ProjectDetailPage] Failed to fetch project names for duplicate check",
          err,
        );
      });

    return () => {
      isCancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenu();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isMenuOpen, closeMenu]);

  useEffect(() => {
    if (!isAddContextModalOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAddContextModal();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isAddContextModalOpen, closeAddContextModal]);

  useEffect(() => {
    hasAppliedEditOnLoadRef.current = false;
  }, [projectId]);

  useEffect(() => {
    if (!isReadOnlyArchive) return;
    setIsMenuOpen(false);
    setIsGeneralEditing(false);
    setIsAddContextModalOpen(false);
  }, [isReadOnlyArchive]);

  useEffect(() => {
    const state = locationState;

    if (!state?.restoreToast) return;
    setFavoriteToast(state.restoreToast);

    navigate(location.pathname, {
      replace: true,
      state: {},
    });
  }, [location.pathname, locationState, navigate]);

  useEffect(() => {
    if (!projectId) return;
    let isCancelled = false;
    const getProjectDetail = isReadOnlyArchive
      ? getArchivedProjectDetail
      : getProject;
    setLoading(true);
    setError(null);
    Promise.all([getProjectDetail(projectId), listFavorites()])
      .then(([api, favoriteItems]) => {
        if (isCancelled) return;
        hydrateFavorites(favoriteItems);
        applyProjectApiToDetailState(api);
      })
      .catch((e) => {
        if (!isCancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });
    return () => {
      isCancelled = true;
    };
  }, [
    projectId,
    isReadOnlyArchive,
    applyProjectApiToDetailState,
    getArchivedProjectDetail,
    getProject,
    hydrateFavorites,
    listFavorites,
  ]);

  useEffect(() => {
    if (hasAppliedEditOnLoadRef.current) return;
    if (!loading && project && locationState?.shouldEditOnLoad) {
      hasAppliedEditOnLoadRef.current = true;
      const nextEditForm = {
        title: project.title,
        projectType: project.projectType ?? "",
        industry: project.industry ?? "",
        description: project.description ?? "",
        associatedEntity: project.associatedEntity ?? "",
        projectStartDate: project.projectStartDate
          ? String(project.projectStartDate).slice(0, 10)
          : "",
        projectEndDate: project.projectEndDate
          ? String(project.projectEndDate).slice(0, 10)
          : "",
      };
      setEditForm(nextEditForm);
      editFormBaselineRef.current = nextEditForm;
      teamMembersBaselineRef.current = cloneTeamMembers(teamMembers);
      contextItemsBaselineRef.current = cloneContextItems(contextItems);
      contextTogglesBaselineRef.current = { ...contextToggles };
      setActiveTab("overview");
      setExpandedSections((prev) => ({
        ...prev,
        general: true,
        context: true,
        "team-members": true,
      }));
      setIsGeneralEditing(true);
    }
  }, [loading, project, locationState, contextItems, contextToggles]);

  useEffect(() => {
    if (
      !lastProjectUpdate ||
      !projectId ||
      lastProjectUpdate.projectId !== projectId
    )
      return;
    if (lastProjectUpdate.kind !== "renamed") return;
    setProject((prev) =>
      prev ? { ...prev, title: lastProjectUpdate.project_name } : prev,
    );
    setEditForm((prev) => ({ ...prev, title: lastProjectUpdate.project_name }));
  }, [projectId, lastProjectUpdate]);

  useEffect(() => {
    const isArchivedProjectUpdate =
      projectId &&
      lastProjectUpdate?.projectId === projectId &&
      lastProjectUpdate?.kind === "archived";

    if (!isArchivedProjectUpdate) return;
    if (location.pathname.includes("/archive/")) return;

    navigate(`${ROUTE_PATHS.HOME}/projects`, {
      state: {
        archiveToast: {
          title: tProject("detail?.messages?.projectArchived", {
            name: project?.title ?? tProject("detail?.messages?.projectNotFound"),
          }),
          variant: "info",
        },
      },
    });
  }, [location.pathname, projectId, project, lastProjectUpdate, navigate, tProject]);

  useEffect(() => {
    const isRestoredCurrentArchivedProject =
      projectId &&
      lastProjectUpdate?.projectId === projectId &&
      lastProjectUpdate?.kind === "updated" &&
      location.pathname.includes("/archive/");

    if (!isRestoredCurrentArchivedProject) return;

    navigate(`${ROUTE_PATHS.HOME}/projects`);
  }, [
    location.pathname,
    projectId,
    project?.title,
    lastProjectUpdate,
    navigate,
  ]);

  useEffect(() => {
    if (!lastChatUpdate) return;
    if (lastChatUpdate.kind === "deleted") {
      setChatSessions((prev) =>
        prev.filter((session) => session.chat_id !== lastChatUpdate.chatId),
      );
      return;
    }
    if (lastChatUpdate.kind === "renamed") {
      setChatSessions((prev) =>
        prev.map((session) =>
          session.chat_id === lastChatUpdate.chatId
            ? { ...session, title: lastChatUpdate.title }
            : session,
        ),
      );
    }
  }, [lastChatUpdate]);

  useEffect(() => {
    getProjectClients()
      .then((clients) => setClientOptions(clients))
      .catch((err) =>
        console.warn("[ProjectDetailPage] Failed to fetch clients", err),
      );
  }, [getProjectClients]);

  useEffect(() => {
    getProjectIndustries()
      .then((industries) => setIndustryOptions(industries))
      .catch((err) =>
        console.warn("[ProjectDetailPage] Failed to fetch industries", err),
      );
  }, [getProjectIndustries]);

  useEffect(() => {
    getProjectTypes()
      .then((types) => {
        setProjectTypeOptions(normalizeProjectTypeDropdownOptions(types));
      })
      .catch((err) => {
        console.warn("[ProjectDetailPage] Failed to fetch project types", err);
        setProjectTypeOptions([]);
      });
  }, [getProjectTypes]);

  const handleAddContext = useCallback(
    async (contextId: string | null) => {
      if (!contextId && contextItems.length >= MAX_CONTEXT_ITEMS_PER_PROJECT) {
        setSaveError(
          `You can add up to ${MAX_CONTEXT_ITEMS_PER_PROJECT} contexts only.`,
        );
        return;
      }

      // Validate inline: Context name and file
      const title = addContextForm.title.trim();
      const hasNewFile =
        addContextForm.files.length > 0 || addContextForm.attachment !== null;
      const hasExistingFile = addContextForm.existingAttachments.length > 0;
      const hasFile = hasNewFile || (!!contextId && hasExistingFile);

      const errors: { name?: string; file?: string } = {};
      if (!title) errors.name = "Context name is required.";
      if (!hasFile)
        errors.file = contextId
          ? "At least one file is required."
          : "At least one file is required to create a context.";

      if (errors.name || errors.file) {
        setContextFormErrors(errors);
        return;
      }
      setContextFormErrors({});

      const description = addContextForm.description || "Context added";
      // Build attachment display string from files array (for editing) or single file (for new)
      let attachmentFromFile: string | null = null;
      if (addContextForm.files.length > 0) {
        // Multiple files mode (editing)
        attachmentFromFile = addContextForm.files
          .map((f) => `${f.name} (${formatFileSize(f.size)})`)
          .join(", ");
      } else if (addContextForm.attachment) {
        // Single file mode (new context)
        attachmentFromFile = `${addContextForm.attachment.name} (${formatFileSize(addContextForm.attachment.size)})`;
      }
      const now = new Date();
      const dateStr = now.toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
      });

      // contextId is passed explicitly from the onClick at call-time (not read from stale closure)
      if (contextId) {
        const rawContextId = contextId.replace(/^context-entity-/, "");

        const uuidPattern =
          /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
        if (!uuidPattern.test(rawContextId)) {
          setSaveError(
            "Cannot update: This context does not have a server-side ID.",
          );
          return;
        }

        const newFiles =
          addContextForm.files.length > 0
            ? addContextForm.files
            : addContextForm.attachment
              ? [addContextForm.attachment]
              : [];

        const newFileNames = new Set(newFiles.map((f) => f.name));
        const retainedExisting = (
          addContextForm.existingAttachments ?? []
        ).filter((att) => !newFileNames.has(att.filename));

        const documentList: Array<{ filename: string; document_id?: string }> =
          [
            ...retainedExisting.map((att) => ({
              filename: att.filename,
              ...(att.document_id ? { document_id: att.document_id } : {}),
            })),
            ...newFiles.map((f) => ({ filename: f.name })),
          ];

        if (documentList.length === 0) {
          setSaveError("At least one document is required to update context.");
          return;
        }

        const attachmentLabels = [
          ...retainedExisting.map(
            (att) => att.displayLabel ?? att.filename,
          ),
          ...newFiles.map((f) => `${f.name} (${formatFileSize(f.size)})`),
        ];
        const attachmentFromList =
          attachmentLabels.length > 0 ? attachmentLabels.join(", ") : null;

        setContextItems((prev) =>
          prev.map((item) =>
            item.id === contextId
              ? {
                  ...item,
                  title,
                  description,
                  attachment: attachmentFromList,
                  attachments: documentList.map((doc) => ({
                    filename: doc.filename,
                    document_id: doc.document_id,
                    displayLabel: doc.filename,
                  })),
                  pendingFiles: newFiles.length > 0 ? newFiles : undefined,
                  pendingDocumentList: documentList,
                }
              : item,
          ),
        );
        closeAddContextModal();
      } else {
        const filesToUpload =
          addContextForm.files.length > 0
            ? addContextForm.files
            : addContextForm.attachment
              ? [addContextForm.attachment]
              : [];

        const newItem: ContextItem = {
          id: `context-draft-${Date.now()}`,
          title,
          date: dateStr,
          description,
          attachment: attachmentFromFile,
          pendingFiles: filesToUpload,
        };
        setContextItems((prev) => [...prev, newItem]);
        setContextToggles((prev) => ({ ...prev, [newItem.id]: false }));
        closeAddContextModal();
      }
    },
    [addContextForm, contextItems.length, closeAddContextModal],
  );

  const clientDropdownOptions: DropdownOption[] = useMemo(
    () =>
      clientOptions.map((c) => ({
        id: String(c.client_id),
        label: c.client_name,
        value: c.client_name,
      })),
    [clientOptions],
  );

  const industryDropdownOptions: DropdownOption[] = useMemo(
    () =>
      _industryOptions
        .filter((i) => i.is_active)
        .map((i) => ({
          id: String(i.id),
          label: i.value,
          value: i.value,
        })),
    [_industryOptions],
  );

  const projectTypeDropdownOptions: DropdownOption[] = useMemo(() => {
    const selected = editForm.projectType.trim();
    if (!selected) {
      return projectTypeOptions;
    }

    const hasSelected = projectTypeOptions.some(
      (option) => option.value.trim().toLowerCase() === selected.toLowerCase(),
    );
    if (hasSelected) {
      return projectTypeOptions;
    }

    return [
      {
        id: `project-type-current-${selected.toLowerCase().replace(/\s+/g, "-")}`,
        label: selected,
        value: selected,
      },
      ...projectTypeOptions,
    ];
  }, [editForm.projectType, projectTypeOptions]);

  const toggleSection = (key: string) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleEditClick = useCallback(() => {
    if (!project) return;
    const nextEditForm = {
      title: project.title,
      projectType: project.projectType ?? "",
      industry: project.industry ?? "",
      description: project.description ?? "",
      associatedEntity: project.associatedEntity ?? "",
      projectStartDate: project.projectStartDate
        ? String(project.projectStartDate).slice(0, 10)
        : "",
      projectEndDate: project.projectEndDate
        ? String(project.projectEndDate).slice(0, 10)
        : "",
      githubRepoLink: project.githubRepoLink ?? "",
      branchName: project.branchName ?? "",
      patToken: project.patToken ?? "",
    };
    setEditForm(nextEditForm);
    editFormBaselineRef.current = nextEditForm;
    teamMembersBaselineRef.current = cloneTeamMembers(teamMembers);
    contextItemsBaselineRef.current = cloneContextItems(contextItems);
    contextTogglesBaselineRef.current = { ...contextToggles };
    setActiveTab("overview");
    setExpandedSections((prev) => ({
      ...prev,
      general: true,
      context: true,
      "team-members": true,
    }));
    setIsGeneralEditing(true);
    closeMenu();
  }, [project, teamMembers, contextItems, contextToggles, closeMenu]);

  const handleSaveEdits = useCallback(async () => {
    if (!projectId || !project || isSaving) return;

    const baseline = editFormBaselineRef.current ?? {
      title: project.title,
      projectType: project.projectType ?? "",
      industry: project.industry ?? "",
      description: project.description ?? "",
      associatedEntity: project.associatedEntity ?? "",
      projectStartDate: normalizeEditDate(project.projectStartDate),
      projectEndDate: normalizeEditDate(project.projectEndDate),
    };

    const payload: UpdateProjectRequest = {};

    const nextProjectName = normalizeEditText(editForm.title);
    const previousProjectName = normalizeEditText(baseline.title);
    if (nextProjectName !== previousProjectName) {
      payload.project_name = nextProjectName;
    }

    if (payload.project_name !== undefined) {
      const activeTakenNames = activeProjectNameEntries
        .filter((entry) => entry.id !== projectId)
        .map((entry) => entry.name);
      const allTakenNames = [...activeTakenNames, ...archivedProjectNames];
      const hasDuplicateName = allTakenNames.some(
        (name) =>
          normalizeProjectNameForComparison(name) ===
          normalizeProjectNameForComparison(payload.project_name),
      );

      if (hasDuplicateName) {
        const suggestedName = buildUniqueProjectName(
          payload.project_name,
          allTakenNames,
        );
        setDuplicateEnteredName(payload.project_name);
        setDuplicateSuggestedName(suggestedName);
        setShowDuplicateNameModal(true);

        const shouldProceed = await new Promise<boolean>((resolve) => {
          duplicateNameResolveRef.current = resolve;
        });
        duplicateNameResolveRef.current = null;

        if (!shouldProceed) {
          requestAnimationFrame(() => {
            projectNameInputRef.current?.focus();
            projectNameInputRef.current?.select();
          });
          return;
        }

        payload.project_name = suggestedName;
      }
    }

    const nextProjectType = normalizeEditText(editForm.projectType);
    const previousProjectType = normalizeEditText(baseline.projectType);
    if (nextProjectType !== previousProjectType) {
      payload.project_type = nextProjectType;
    }

    const nextDescription = normalizeEditText(editForm.description);
    const previousDescription = normalizeEditText(baseline.description);
    if (nextDescription !== previousDescription) {
      payload.project_description = nextDescription;
    }

    const nextClient = normalizeEditText(editForm.associatedEntity);
    const previousClient = normalizeEditText(baseline.associatedEntity);
    if (nextClient !== previousClient) {
      payload.client = nextClient;
    }

    const nextIndustry = normalizeEditText(editForm.industry);
    const previousIndustry = normalizeEditText(baseline.industry);
    if (nextIndustry !== previousIndustry) {
      payload.industry = nextIndustry ? [nextIndustry] : [];
    }

    const nextStartDate = normalizeEditDate(editForm.projectStartDate);
    const previousStartDate = normalizeEditDate(baseline.projectStartDate);
    if (nextStartDate !== previousStartDate) {
      payload.project_start_date = nextStartDate;
    }

    const nextEndDate = normalizeEditDate(editForm.projectEndDate);
    const previousEndDate = normalizeEditDate(baseline.projectEndDate);
    if (nextEndDate !== previousEndDate) {
      payload.project_end_date = nextEndDate;
    }

    const baselineTeamMembers = teamMembersBaselineRef.current ?? [];
    if (!areTeamMembersEquivalent(teamMembers, baselineTeamMembers)) {
      payload.team_members = teamMembers.map((member) => ({
        id: (member.id ?? "").trim(),
        first_name: member.first_name ?? "",
        last_name: member.last_name ?? "",
        role: member.role ?? "",
        email: member.email ?? "",
      }));
    }

    const contextBaseline = contextItemsBaselineRef.current ?? [];
    const hasContextChanges = contextItemsHaveChanges(
      contextItems,
      contextBaseline,
    );
    const hasProjectFieldChanges = Object.keys(payload).length > 0;

    if (!hasProjectFieldChanges && !hasContextChanges) {
      setSaveError(null);
      setIsGeneralEditing(false);
      editFormBaselineRef.current = null;
      teamMembersBaselineRef.current = [];
      contextItemsBaselineRef.current = null;
      contextTogglesBaselineRef.current = null;
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    const saveStartedAt = Date.now();
    try {
      const optimisticTeamMembers =
        payload.team_members !== undefined
          ? cloneTeamMembers(teamMembers)
          : undefined;

      if (hasContextChanges) {
        const baselineById = new Map(
          contextBaseline.map((item) => [item.id, item]),
        );
        const newItems = contextItems.filter((item) => !baselineById.has(item.id));
        if (newItems.length > 0) {
          const allFiles: File[] = [];
          const contextsPayload: Array<{
            name: string;
            desc: string;
            files: string;
          }> = [];

          for (const item of newItems) {
            const files = item.pendingFiles ?? [];
            if (files.length === 0) continue;
            const indices: number[] = [];
            files.forEach((file) => {
              indices.push(allFiles.length);
              allFiles.push(file);
            });
            contextsPayload.push({
              name: item.title,
              desc: item.description,
              files: indices.join(","),
            });
          }

          if (contextsPayload.length > 0 && allFiles.length > 0) {
            await createBatchContexts({
              project_id: projectId,
              contexts: contextsPayload,
              files: allFiles,
            });
          }
        }

        for (const item of contextItems) {
          const baseline = baselineById.get(item.id);
          if (!baseline || !item.id.startsWith("context-entity-")) continue;

          const titleChanged = baseline.title !== item.title;
          const descriptionChanged = baseline.description !== item.description;
          const filesChanged =
            (item.pendingFiles?.length ?? 0) > 0 ||
            item.attachment !== baseline.attachment;
          if (!titleChanged && !descriptionChanged && !filesChanged) continue;

          const rawContextId = item.id.replace(/^context-entity-/, "");
          const newFiles = item.pendingFiles ?? [];
          const documentList =
            item.pendingDocumentList ??
            (item.attachments ?? []).map((att) => ({
              filename: att.filename,
              ...(att.document_id ? { document_id: att.document_id } : {}),
            }));

          if (documentList.length === 0) {
            throw new Error(
              "At least one document is required to update context.",
            );
          }

          await editProjectContext(rawContextId, {
            project_id: projectId,
            ...(titleChanged ? { context_title: item.title } : {}),
            ...(descriptionChanged
              ? { context_description: item.description }
              : {}),
            document_list: documentList,
            files: newFiles,
          });
        }
      }

      if (hasProjectFieldChanges) {
        await updateProject(projectId, payload);
        if (payload.project_name !== undefined) {
          markProjectUpdated({
            projectId,
            project_name: payload.project_name,
            previous_project_name: previousProjectName || undefined,
            kind: "renamed",
          });
        } else {
          markProjectUpdated({
            projectId,
            project_name: (project.title ?? "").trim(),
            kind: "updated",
          });
        }
      } else {
        markProjectUpdated({
          projectId,
          project_name: (project.title ?? "").trim(),
          kind: "updated",
        });
      }

      const fresh = await getProject(projectId);
      applyProjectApiToDetailState(fresh, optimisticTeamMembers);
      setActivityLogRefreshKey((value) => value + 1);
      setIsGeneralEditing(false);
      editFormBaselineRef.current = null;
      teamMembersBaselineRef.current = [];
      contextItemsBaselineRef.current = null;
      contextTogglesBaselineRef.current = null;
      window.dispatchEvent(
        new CustomEvent("project-saved", {
          detail: {
            projectId,
            message: tProject("detail?.messages?.projectSavedSuccessfully"),
          },
        }),
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : tProject("detail?.messages?.saveProjectFailed");
      setSaveError(message);
      console.error("[ProjectDetailPage] Failed to save:", err);
    } finally {
      const elapsed = Date.now() - saveStartedAt;
      const remaining = Math.max(0, MIN_PROJECT_UPDATE_LOADING_MS - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      setIsSaving(false);
    }
  }, [
    activeProjectNameEntries,
    archivedProjectNames,
    projectId,
    project,
    editForm,
    teamMembers,
    contextItems,
    updateProject,
    markProjectUpdated,
    getProject,
    applyProjectApiToDetailState,
    createBatchContexts,
    editProjectContext,
    isSaving,
  ]);

  const handleCancelEdits = useCallback(() => {
    if (!project) return;
    setSaveError(null);
    setIsAddContextModalOpen(false);
    setEditingContextId(null);
    setAddContextForm({
      title: "",
      description: "",
      attachment: null,
      files: [],
      existingAttachmentLabels: [],
      existingAttachments: [],
    });
    const baseline = editFormBaselineRef.current;
    if (baseline) {
      setEditForm(baseline);
      setTeamMembers(cloneTeamMembers(teamMembersBaselineRef.current));
    } else {
      setEditForm({
        title: project.title,
        projectType: project.projectType ?? "",
        industry: project.industry ?? "",
        description: project.description ?? "",
        associatedEntity: project.associatedEntity ?? "",
        projectStartDate: project.projectStartDate
          ? String(project.projectStartDate).slice(0, 10)
          : "",
        projectEndDate: project.projectEndDate
          ? String(project.projectEndDate).slice(0, 10)
          : "",
        githubRepoLink: "",
        branchName: "",
        patToken: "",
      });
    }
    const contextBaseline = contextItemsBaselineRef.current;
    if (contextBaseline) {
      setContextItems(cloneContextItems(contextBaseline));
    }
    const togglesBaseline = contextTogglesBaselineRef.current;
    if (togglesBaseline) {
      setContextToggles({ ...togglesBaseline });
    }
    editFormBaselineRef.current = null;
    teamMembersBaselineRef.current = [];
    contextItemsBaselineRef.current = null;
    contextTogglesBaselineRef.current = null;
    setIsGeneralEditing(false);
  }, [project]);

  const handleBack = () => {
    navigate(`${ROUTE_PATHS.HOME}/projects`);
  };

  const handleProjectFavoriteToggle = useCallback(async () => {
    if (!projectId) return;
    const result = await toggleFavorite({
      entityType: "project",
      entityId: projectId,
      currentIsFavorite: isProjectFavorite,
      title: project?.title ?? "Project",
      readOnly: isReadOnlyArchive,
    });
    if (!result.ok) {
      console.error("Failed to update favorite: project", projectId);
    }
    setFavoriteToast(result.toast);
  }, [
    projectId,
    project?.title,
    isProjectFavorite,
    isReadOnlyArchive,
    toggleFavorite,
  ]);

  const handleChatSessionFavoriteToggle = useCallback(
    async (session: ProjectChatSessionInfo) => {
      const chatId = session.chat_id;
      if (!chatId) return;

      const result = await toggleFavorite({
        entityType: "chat_session",
        entityId: chatId,
        currentIsFavorite: favoritedChatSessionIds.has(chatId),
        title: getChatSessionDisplayTitle(
          session.title,
          tProject("detail?.messages?.chatTitleFallback"),
        ),
        projectId: project?.id ?? projectId,
        readOnly: isReadOnlyArchive,
      });

      if (!result.ok) {
        console.error("Failed to update favorite: chat_session", chatId);
      }
      setFavoriteToast(result.toast);
    },
    [
      favoritedChatSessionIds,
      isReadOnlyArchive,
      project?.id,
      projectId,
      tProject,
      toggleFavorite,
    ],
  );

  const handleRestoreProject = useCallback(async () => {
    if (!projectId || isRestoringProject || !isCurrentUserProjectOwner) return;

      const displayProjectName = project?.title?.trim() || t("untitled");
    try {
      const restored = await restoreProjectById({
        projectId,
        projectName: displayProjectName,
      });
      if (!restored) return;

      navigate(`${ROUTE_PATHS.HOME}/projects/${projectId}`, {
        replace: true,
        state: {
          restoreToast: {
            title: tProject("detail?.messages?.projectRestored", {
              name: displayProjectName,
            }),
            variant: "success",
          },
        },
      });
    } catch (err) {
      const message =
        err instanceof Error && err.message.trim() !== ""
          ? err.message
          : tProject("detail?.messages?.projectRestoreFailed");
      setFavoriteToast({
        title: message,
        variant: "error",
      });
    }
  }, [
    isRestoringProject,
    navigate,
    project?.title,
    projectId,
    restoreProjectById,
    t,
    tProject,
  ]);

  const performProjectArchive = useCallback(
    async ({ projectId: targetProjectId }: { projectId: string }) => {
      try {
        await archiveProject(targetProjectId);
        syncDeletionSuccess({
          entityType: "project",
          entityId: targetProjectId,
        });
        navigate(`${ROUTE_PATHS.HOME}/projects`, {
          state: {
            archiveToast: {
              title: tProject("detail?.messages?.projectArchived", {
                name: project?.title?.trim() || t("untitled"),
              }),
              variant: "info",
            },
          },
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message.trim() !== ""
            ? err.message
            : tProject("detail?.messages?.projectDeleteFailed");
        setFavoriteToast({
          title: message,
          variant: "error",
        });
        throw err;
      }
    },
    [archiveProject, navigate, project, t, tProject],
  );

  const {
    deleteTarget: projectDeleteTarget,
    isDeleteDialogOpen: isProjectDeleteDialogOpen,
    isDeleting: isDeletingProject,
    requestDeleteConfirmation: requestProjectArchiveConfirmation,
    closeDeleteConfirmation: closeProjectDeleteConfirmation,
    confirmDelete: confirmProjectDelete,
  } = useProjectDeleteConfirmation(performProjectArchive);

  const sortedChatSessions = [...chatSessions].sort((left, right) => {
    const leftIsFavorite = favoritedChatSessionIds.has(left.chat_id) ? 1 : 0;
    const rightIsFavorite = favoritedChatSessionIds.has(right.chat_id) ? 1 : 0;

    // Keep original relative order within each group, but always show favorites first.
    return rightIsFavorite - leftIsFavorite;
  });

  if (!projectId) {
    navigate(`${ROUTE_PATHS.HOME}/projects`);
    return null;
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12">
        <p className="text-text-secondary">
          {tProject("detail?.messages?.loadingProject")}
        </p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex flex-col items-center justify-center p-12">
        <p className="text-text-secondary mb-4">
          {error ?? tProject("detail?.messages?.projectNotFound")}
        </p>
        <button
          type="button"
          onClick={handleBack}
          className="text-primary hover:underline"
        >
          {tProject("detail?.messages?.backToAllProjects")}
        </button>
      </div>
    );
  }
  return (
    <>
      <div
        className={`flex min-h-0 flex-col items-start pt-4 px-5 w-full ${isGeneralEditing ? "pb-24" : "pb-8"}`}
      >
        {/* Back link */}
        <button
          type="button"
          onClick={handleBack}
          className="flex items-center gap-1.5 text-[13px] text-[color:var(--color-text-primary)] hover:text-primary mb-5"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            className="text-primary shrink-0"
          >
            <path
              d="M8.75 3.5L5.25 7L8.75 10.5"
              stroke="currentColor"
              strokeWidth="1.17"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {tProject("detail?.labels?.allProjects")}
        </button>

        {/* Card: px-6 py-6 (project header) */}
        <div className="bg-[var(--color-bg-white)] rounded-2xl border border-[var(--color-border-default)] w-full overflow-hidden px-6 py-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bg-muted)]">
                <img src={FolderOpenIcon} className="w-5 h-5" alt="" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold text-[color:var(--color-text-primary)] leading-7">
                  {project.title}
                </h2>
                <p className="text-[14px] text-[color:var(--color-text-secondary)] mt-0.5">
                  {project.associatedEntity}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isReadOnlyArchive ? (
                <>
                  <button
                    type="button"
                    className="px-5 py-2.5 rounded-xl inline-flex justify-start items-center gap-2 transition-opacity hover:opacity-90 disabled:opacity-60"
                    style={{ background: "var(--gradient-reinvent)" }}
                    onClick={() => {
                      void handleRestoreProject();
                    }}
                    disabled={isRestoringProject}
                  >
                    <img src={FolderIcon} className="w-4 h-4" alt="folder" />
                    <div className="text-center justify-center text-white text-sm font-medium font-['Inter'] leading-5">
                      {isRestoringProject
                        ? tProject("detail?.actions?.restoring")
                        : tProject("detail?.actions?.restore")}
                    </div>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="flex size-9 items-center justify-center rounded-xl border border-[var(--color-border-default)] hover:bg-bg-muted"
                    aria-label={
                      isProjectFavorite
                        ? tProject("detail?.aria?.projectFavoriteRemove")
                        : tProject("detail?.aria?.projectFavoriteAdd")
                    }
                    onClick={() => {
                      void handleProjectFavoriteToggle();
                    }}
                  >
                    <img
                      src={isProjectFavorite ? BookmarkCheckIcon : BookmarkIcon}
                      className="w-5 h-5"
                      alt={
                        isProjectFavorite
                          ? tProject("detail?.aria?.projectFavoriteRemove")
                          : tProject("detail?.aria?.projectFavoriteAdd")
                      }
                    />
                  </button>
                  <button
                    ref={menuButtonRef}
                    type="button"
                    className="flex size-9 items-center justify-center rounded-xl border border-[var(--color-border-default)] hover:bg-bg-muted"
                    aria-label={tProject("detail?.aria?.moreOptions")}
                    aria-expanded={isMenuOpen}
                    aria-haspopup="menu"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsMenuOpen((prev) => !prev);
                    }}
                  >
                    <img src={DotsVerticalIcon} className="w-5 h-5" alt="" />
                  </button>
                </>
              )}
            </div>
          </div>
          {isMenuOpen &&
            !isReadOnlyArchive &&
            menuButtonRef.current &&
            createPortal(
              <>
                <div
                  role="presentation"
                  className="fixed inset-0 z-[998]"
                  aria-hidden
                  onClick={closeMenu}
                />
                <div
                  role="menu"
                  className="fixed z-[999] min-w-[140px] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-white)] py-2 shadow-lg"
                  style={{
                    left:
                      menuButtonRef.current.getBoundingClientRect().right - 140,
                    top:
                      menuButtonRef.current.getBoundingClientRect().bottom + 4,
                  }}
                >
                  {(() => {
                    // Capability flags come from the BFF (OPA-derived role →
                    // permission matrix). Editor + Owner can edit; only Owner
                    // can archive. When the flag is missing (legacy responses)
                    // we *show* the affordance enabled to preserve current
                    // UX — the server-side check still enforces the rule.
                    const caps = project.permissions?.capabilities ?? {};
                    const canEditProject = caps.can_edit ?? true;
                    const canArchiveProject = caps.can_archive ?? true;
                    return (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          disabled={isGeneralEditing || !canEditProject}
                          aria-disabled={isGeneralEditing || !canEditProject}
                          title={
                            canEditProject
                              ? undefined
                              : "You don't have permission to edit this project"
                          }
                          className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-[color:var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-colors disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isGeneralEditing && canEditProject) {
                              handleEditClick();
                            }
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          disabled={!canArchiveProject}
                          aria-disabled={!canArchiveProject}
                          title={
                            canArchiveProject
                              ? undefined
                              : 'Only the Project Owner can archive this project'
                          }
                          className="w-full px-4 py-2.5 text-left text-[14px] font-medium text-[color:var(--color-text-primary)] hover:bg-[var(--color-bg-hover-light)] transition-colors disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!canArchiveProject) return;
                            closeMenu();
                            requestProjectArchiveConfirmation({
                              projectId,
                              projectName: project.title,
                            });
                          }}
                        >
                          Archive
                        </button>
                      </>
                    );
                  })()}
                </div>
              </>,
              document.body,
            )}
          <p className="text-[14px] text-[color:var(--color-text-secondary)] leading-[22px] mt-4">
            {project.description}
          </p>
          <div className="flex items-center gap-2 mt-4 text-[14px] text-[color:var(--color-text-secondary)]">
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              className="shrink-0"
            >
              <path
                d="M4.667 1.167V3.5M9.333 1.167V3.5M1.75 5.833h10.5M2.333 6.417v5.833a1.167 1.167 0 001.167 1.167h6.667a1.167 1.167 0 001.167-1.167V6.417"
                stroke="currentColor"
                strokeWidth="1.17"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="font-medium text-[color:var(--color-text-primary)]">
              {tProject("detail?.labels?.createdOn")}
            </span>
            <span>{project.createdFormatted || project.date}</span>
          </div>
        </div>

        {/* Transparent gap - shows gradient background */}
        <div className="h-4 shrink-0" aria-hidden />

        {/* Card: Tabs */}
        <div className=" w-full overflow-hidden">
          <div className="px-6">
            <div className="flex gap-8">
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className={`pb-3 pt-4 text-[14px] transition-colors ${
                  activeTab === "overview"
                    ? "text-[color:var(--color-text-primary)] font-medium border-b-2 border-primary -mb-px"
                    : "text-[color:var(--color-text-secondary)] font-normal hover:text-[color:var(--color-text-primary)]"
                }`}
              >
                {tProject("detail?.labels?.overview")}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("chat-sessions")}
                className={`pb-3 pt-4 text-[14px] transition-colors ${
                  activeTab === "chat-sessions"
                    ? "text-[color:var(--color-text-primary)] font-medium border-b-2 border-primary -mb-px"
                    : "text-[color:var(--color-text-secondary)] font-normal hover:text-[color:var(--color-text-primary)]"
                }`}
              >
                {tProject("detail?.labels?.chatSessions")}
              </button>
            </div>
          </div>
        </div>

        {/* Transparent gap - shows gradient background */}
        <div className="h-4 shrink-0" aria-hidden />

        {/* Tab-specific content */}
        {activeTab === "chat-sessions" ? (
          <div className="bg-[var(--color-bg-white)] rounded-2xl border border-[var(--color-border-default)] w-full overflow-hidden mb-5">
            <ChatSessionsList
              projectId={project.id}
              chatSessions={sortedChatSessions}
              favoritedChatSessionIds={favoritedChatSessionIds}
              onChatSessionFavoriteToggle={handleChatSessionFavoriteToggle}
              readOnly={isReadOnlyArchive}
            />
          </div>
        ) : (
          (() => {
            const overviewSections = [
              "general",
              "context",
              "team-members",
              "policies",
              "activity-log",
            ] as const;
            return overviewSections.map((section, idx) => {
              const label =
                section === "general"
                  ? tProject("detail?.labels?.general")
                  : section === "team-members"
                    ? tProject("detail?.labels?.teamMembers")
                    : section === "activity-log"
                      ? tProject("detail?.labels?.activityLog")
                      : section === "context"
                        ? isGeneralEditing && isAddContextModalOpen
                          ? editingContextId
                            ? tProject("detail?.labels?.updateContext")
                            : tProject("detail?.labels?.addNewContext")
                          : tProject("detail?.labels?.context")
                        : tProject("detail?.labels?.policies");
              const isOpen = expandedSections[section] ?? true;

              return (
                <Fragment key={section}>
                  {idx > 0 && <div className="h-4 shrink-0" aria-hidden />}
                  <div
                    className={`bg-[var(--color-bg-white)] rounded-2xl border border-[var(--color-border-default)] w-full px-4 ${
                      section === "team-members" && isOpen
                        ? "relative z-20 overflow-visible"
                        : "overflow-hidden"
                    } ${idx === overviewSections.length - 1 ? "mb-5" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSection(section)}
                      className="w-full flex items-center justify-between py-4 hover:bg-bg-muted/50 transition-colors"
                    >
                      <span className="text-[15px] font-medium text-[color:var(--color-text-primary)]">
                        {label}
                      </span>
                      <ChevronIcon open={isOpen} />
                    </button>
                    {isOpen && (
                      <div className="pb-5 pt-0">
                        {section === "general" && (
                          <div className="py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.projectName")}
                                </label>
                                {isGeneralEditing ? (
                                  <input
                                    ref={projectNameInputRef}
                                    id="project-detail-project-name"
                                    type="text"
                                    value={editForm.title}
                                    onChange={(e) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        title: e.target.value,
                                      }))
                                    }
                                    placeholder={tProject("detail?.placeholders?.projectName")}
                                    className={INPUT_STYLE}
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.title}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.projectType")}
                                </label>
                                {isGeneralEditing ? (
                                  <Dropdown
                                    options={projectTypeDropdownOptions}
                                    value={editForm.projectType}
                                    onChange={(value) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        projectType: value,
                                      }))
                                    }
                                    placeholder={tProject("detail?.placeholders?.projectType")}
                                    className="w-full"
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.projectType || "—"}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.industry")}
                                </label>
                                {isGeneralEditing ? (
                                  <Dropdown
                                    options={industryDropdownOptions}
                                    value={editForm.industry}
                                    onChange={(value) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        industry: value,
                                      }))
                                    }
                                    placeholder={tProject("detail?.placeholders?.industry")}
                                    className="w-full"
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.industry || "—"}
                                  </p>
                                )}
                              </div>
                              <div className="md:col-span-3">
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.description")}
                                </label>
                                {isGeneralEditing ? (
                                  <textarea
                                    value={editForm.description}
                                    onChange={(e) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        description: e.target.value,
                                      }))
                                    }
                                    placeholder={tProject("detail?.placeholders?.description")}
                                    className={`${INPUT_STYLE} h-[69px] min-h-[69px] resize-none`}
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)] leading-6">
                                    {project.description}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.client")}
                                </label>
                                {isGeneralEditing ? (
                                  <Dropdown
                                    options={clientDropdownOptions}
                                    value={editForm.associatedEntity}
                                    onChange={(value) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        associatedEntity: value,
                                      }))
                                    }
                                    placeholder={tProject("detail?.placeholders?.client")}
                                    className="w-full"
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.associatedEntity}
                                  </p>
                                )}
                              </div>
                              {(isGeneralEditing
                                ? isItsmProjectType(editForm.projectType)
                                : isItsmProjectType(project.projectType)) && (
                                <>
                                  <div className="md:col-span-1">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {tProject("detail?.labels?.githubRepositoryLink")}
                                    </label>
                                    {isGeneralEditing ? (
                                      <input
                                        type="text"
                                        value={editForm.githubRepoLink || ""}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({
                                            ...prev,
                                            githubRepoLink: e.target.value,
                                          }))
                                        }
                                        placeholder="https://github.com/owner/repo"
                                        className={INPUT_STYLE}
                                      />
                                    ) : (
                                      <p className="text-[15px] text-[color:var(--color-text-primary)] break-all">
                                        {project.githubRepoLink || "-"}
                                      </p>
                                    )}
                                  </div>
                                  <div className="md:col-span-1">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {tProject("detail?.labels?.branchName")}
                                    </label>
                                    {isGeneralEditing ? (
                                      <input
                                        type="text"
                                        value={editForm.branchName || ""}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({
                                            ...prev,
                                            branchName: e.target.value,
                                          }))
                                        }
                                        placeholder="main"
                                        className={INPUT_STYLE}
                                      />
                                    ) : (
                                      <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                        {project.branchName || "-"}
                                      </p>
                                    )}
                                  </div>
                                  <div className="md:col-span-1">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {tProject("detail?.labels?.patToken")}
                                    </label>
                                    {isGeneralEditing ? (
                                      <input
                                        type="password"
                                        value={editForm.patToken || ""}
                                        onChange={(e) =>
                                          setEditForm((prev) => ({
                                            ...prev,
                                            patToken: e.target.value,
                                          }))
                                        }
                                        placeholder={tProject("detail?.placeholders?.patToken")}
                                        className={INPUT_STYLE}
                                      />
                                    ) : (
                                      <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                        {project.hasPatToken ? "***" : "-"}
                                      </p>
                                    )}
                                  </div>
                                </>
                              )}
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.startDate")}
                                </label>
                                {isGeneralEditing ? (
                                  <input
                                    type="date"
                                    value={editForm.projectStartDate}
                                    onChange={(e) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        projectStartDate: e.target.value,
                                      }))
                                    }
                                    className={INPUT_STYLE}
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.projectStartDate
                                      ? new Date(
                                          project.projectStartDate,
                                        ).toLocaleDateString("en-US")
                                      : "—"}
                                  </p>
                                )}
                              </div>
                              <div>
                                <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                  {tProject("detail?.labels?.endDate")}
                                </label>
                                {isGeneralEditing ? (
                                  <input
                                    type="date"
                                    value={editForm.projectEndDate}
                                    onChange={(e) =>
                                      setEditForm((prev) => ({
                                        ...prev,
                                        projectEndDate: e.target.value,
                                      }))
                                    }
                                    className={INPUT_STYLE}
                                  />
                                ) : (
                                  <p className="text-[15px] text-[color:var(--color-text-primary)]">
                                    {project.projectEndDate
                                      ? new Date(
                                          project.projectEndDate,
                                        ).toLocaleDateString("en-US")
                                      : "—"}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                        {section === "context" && (
                          <div className="py-4">
                            {isGeneralEditing && isAddContextModalOpen ? (
                              <div className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] p-4">
                                <div className="flex flex-col gap-6 w-full">
                                  <div className="flex flex-col w-full">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {tProject("detail?.labels?.contextName")}
                                    </label>
                                    <input
                                      type="text"
                                      value={addContextForm.title}
                                      onChange={(e) => {
                                        setAddContextForm((prev) => ({
                                          ...prev,
                                          title: e.target.value,
                                        }));
                                        if (contextFormErrors.name)
                                          setContextFormErrors((prev) => ({
                                            ...prev,
                                            name: undefined,
                                          }));
                                      }}
                                      placeholder={tProject("detail?.placeholders?.contextName")}
                                      className={`${INPUT_STYLE} ${contextFormErrors.name ? "border-[var(--color-danger)] focus:ring-[var(--color-danger)]" : ""}`}
                                    />
                                    {contextFormErrors.name && (
                                      <p className="mt-1 flex items-center gap-1 text-[12px] text-[color:var(--color-danger)]">
                                        <span aria-hidden>⊙</span>
                                        {contextFormErrors.name}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex flex-col w-full">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {tProject("detail?.labels?.description")}
                                    </label>
                                    <textarea
                                      value={addContextForm.description}
                                      onChange={(e) =>
                                        setAddContextForm((prev) => ({
                                          ...prev,
                                          description: e.target.value,
                                        }))
                                      }
                                      placeholder={tProject("detail?.placeholders?.contextDescription")}
                                      className={`${INPUT_STYLE} h-[69px] min-h-[69px] resize-none`}
                                    />
                                  </div>
                                  <div className="flex flex-col w-full">
                                    <label className="block text-[12px] font-medium text-[color:var(--color-text-secondary)] mb-1">
                                      {editingContextId
                                        ? tProject("detail?.labels?.documents")
                                        : tProject("detail?.labels?.document")}
                                    </label>
                                    {editingContextId ? (
                                      <div className="flex flex-col gap-3">
                                        {/* ── Existing documents (Scenario 2: remove by clicking ×) ── */}
                                        {addContextForm.existingAttachmentLabels
                                          .length > 0 && (
                                          <div className="flex flex-col gap-1.5">
                                            <p className="text-[11px] font-medium text-[color:var(--color-text-secondary)] uppercase tracking-wide">
                                              {tProject("detail?.labels?.existingDocuments")}
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                              {addContextForm.existingAttachmentLabels.map(
                                                (label, idx) => (
                                                  <div
                                                    key={idx}
                                                    className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                                                  >
                                                    <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
                                                    <AppTooltip
                                                      content={label}
                                                      multiline
                                                    >
                                                      <Typography
                                                        variant="body-sm"
                                                        as="span"
                                                      >
                                                        {label}
                                                      </Typography>
                                                    </AppTooltip>
                                                    <IconButton
                                                      icon={MdClose}
                                                      aria-label={`Remove ${label}`}
                                                      size="xs"
                                                      variant="minimal"
                                                      shape="rounded"
                                                      className="ml-1 text-[color:var(--color-text-secondary)] hover:bg-[var(--color-bg-hover-light)]"
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        setAddContextForm(
                                                          (prev) => ({
                                                            ...prev,
                                                            existingAttachmentLabels:
                                                              prev.existingAttachmentLabels.filter(
                                                                (_, i) =>
                                                                  i !== idx,
                                                              ),
                                                            existingAttachments:
                                                              prev.existingAttachments.filter(
                                                                (_, i) =>
                                                                  i !== idx,
                                                              ),
                                                          }),
                                                        );
                                                      }}
                                                    />
                                                  </div>
                                                ),
                                              )}
                                            </div>
                                          </div>
                                        )}
                                        {/* ── New / replacement file upload (Scenarios 1 & 3) ── */}
                                        <div className="flex flex-col gap-1">
                                          <AddContextDocumentInput
                                            file={addContextForm.attachment}
                                            files={addContextForm.files}
                                            existingFileCount={
                                              addContextForm.existingAttachments
                                                .length
                                            }
                                            onFileChange={(file) =>
                                              setAddContextForm((prev) => ({
                                                ...prev,
                                                attachment: file,
                                              }))
                                            }
                                            onFilesChange={(newFiles) => {
                                              // Auto-remove existing chips whose filename is covered by a new upload (Replace scenario)
                                              const newFileNames = new Set(
                                                newFiles.map((f) => f.name),
                                              );
                                              setAddContextForm((prev) => ({
                                                ...prev,
                                                files: newFiles,
                                                existingAttachmentLabels:
                                                  prev.existingAttachmentLabels.filter(
                                                    (_, i) =>
                                                      !newFileNames.has(
                                                        prev
                                                          .existingAttachments[
                                                          i
                                                        ]?.filename,
                                                      ),
                                                  ),
                                                existingAttachments:
                                                  prev.existingAttachments.filter(
                                                    (att) =>
                                                      !newFileNames.has(
                                                        att.filename,
                                                      ),
                                                  ),
                                              }));
                                              if (newFiles.length > 0)
                                                setContextFormErrors(
                                                  (prev) => ({
                                                    ...prev,
                                                    file: undefined,
                                                  }),
                                                );
                                            }}
                                            multiple={true}
                                            hasError={!!contextFormErrors.file}
                                          />
                                        </div>
                                      </div>
                                    ) : (
                                      <AddContextDocumentInput
                                        file={addContextForm.attachment}
                                        files={addContextForm.files}
                                        existingFileCount={0}
                                        onFileChange={(file) => {
                                          setAddContextForm((prev) => ({
                                            ...prev,
                                            attachment: file,
                                          }));
                                          if (file)
                                            setContextFormErrors((prev) => ({
                                              ...prev,
                                              file: undefined,
                                            }));
                                        }}
                                        onFilesChange={(files) => {
                                          setAddContextForm((prev) => ({
                                            ...prev,
                                            files,
                                          }));
                                          if (files.length > 0)
                                            setContextFormErrors((prev) => ({
                                              ...prev,
                                              file: undefined,
                                            }));
                                        }}
                                        multiple={true}
                                        hasError={!!contextFormErrors.file}
                                      />
                                    )}
                                    {contextFormErrors.file && (
                                      <p className="mt-1 flex items-center gap-1 text-[12px] text-[color:var(--color-danger)]">
                                        <span aria-hidden>⊙</span>
                                        {contextFormErrors.file}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                {saveError && (
                                  <p
                                    className="mt-3 text-[13px] text-[color:var(--color-danger)]"
                                    role="alert"
                                  >
                                    {saveError}
                                  </p>
                                )}
                                <div className="flex justify-end gap-2 mt-4">
                                  <button
                                    type="button"
                                    onClick={closeAddContextModal}
                                    disabled={isSaving}
                                    className="rounded-md border border-[var(--color-border-default)] px-4 py-2 text-[14px] font-medium text-[color:var(--color-text-primary)] hover:bg-bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleAddContext(editingContextId)
                                    }
                                    disabled={isAddContextActionDisabled}
                                    className="rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {isSaving
                                      ? t("saving")
                                      : editingContextId
                                        ? "Submit"
                                        : "Add"}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                {isGeneralEditing && (
                                  <div className="flex items-center justify-between mb-4">
                                    <span className="text-[15px] font-medium text-[color:var(--color-text-primary)]">
                                      Context ({contextItems.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingContextId(null);
                                        setAddContextForm({
                                          title: "",
                                          description: "",
                                          attachment: null,
                                          files: [],
                                          existingAttachmentLabels: [],
                                          existingAttachments: [],
                                        });
                                        setSaveError(null);
                                        setIsAddContextModalOpen(true);
                                      }}
                                      className="rounded-md bg-primary px-4 py-2 text-[14px] font-medium text-white hover:opacity-90 transition-opacity flex items-center gap-1.5"
                                    >
                                      <span>+</span>
                                      Add Context
                                    </button>
                                  </div>
                                )}
                                <div
                                  ref={contextTilesRef}
                                  className="space-y-1"
                                >
                                  {contextItems.length === 0 && (
                                    <div className="flex min-h-[80px] items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] text-sm text-[color:var(--color-text-secondary)]">
                                      {tProject("detail?.messages?.noContextsAvailable")}
                                    </div>
                                  )}
                                  {contextItems.map((item) => (
                                    <div
                                      key={item.id}
                                      className="flex items-center justify-between gap-4 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-white)] p-4"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 mb-1">
                                          <p className="text-[14px] font-medium text-[color:var(--color-text-primary)]">
                                            {item.title}
                                          </p>
                                          <span className="shrink-0 text-[12px] text-[color:var(--color-text-secondary)]">
                                            {item.date}
                                          </span>
                                        </div>
                                        <p className="text-[12px] text-[color:var(--color-text-secondary)] mb-2">
                                          {item.description}
                                        </p>
                                        {item.attachment && (
                                          <div className="mt-2 flex flex-wrap items-center gap-2">
                                            {item.attachment
                                              .split(",")
                                              .map((label, i) => {
                                                const trimmed = label.trim();
                                                if (!trimmed) return null;
                                                return (
                                                  <div
                                                    key={i}
                                                    className="inline-flex items-center gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-muted)] px-2.5 py-1"
                                                  >
                                                    <RiAttachment2 className="w-3.5 h-3.5 text-[color:var(--color-text-secondary)] flex-shrink-0" />
                                                    <AppTooltip
                                                      content={trimmed}
                                                      multiline
                                                    >
                                                      <Typography
                                                        variant="body-sm"
                                                        as="span"
                                                      >
                                                        {trimmed}
                                                      </Typography>
                                                    </AppTooltip>
                                                  </div>
                                                );
                                              })}
                                          </div>
                                        )}
                                      </div>
                                      <div
                                        className={`flex shrink-0 items-center gap-2 ${
                                          !isGeneralEditing
                                            ? "opacity-50 pointer-events-none"
                                            : ""
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={contextToggles[item.id]}
                                          disabled
                                          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors cursor-not-allowed opacity-50 ${
                                            contextToggles[item.id]
                                              ? "bg-primary"
                                              : "bg-[var(--color-border-default-alt)]"
                                          }`}
                                        >
                                          <span
                                            className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-[var(--color-bg-white)] shadow-sm transition-transform ${
                                              contextToggles[item.id]
                                                ? "translate-x-4"
                                                : "translate-x-0"
                                            }`}
                                          />
                                        </button>
                                        <div
                                          className="h-5 w-px bg-[var(--color-border-default-alt)]"
                                          aria-hidden
                                        />
                                        <button
                                          type="button"
                                          disabled={!isGeneralEditing}
                                          className="flex size-8 items-center justify-center rounded hover:bg-[var(--color-bg-muted-alt)] text-[color:var(--color-text-secondary)] disabled:cursor-not-allowed"
                                          aria-label={tProject("detail?.aria?.edit")}
                                          onClick={() =>
                                            isGeneralEditing &&
                                            handleEditContext(item)
                                          }
                                        >
                                          <img
                                            src={EditIcon}
                                            alt=""
                                            className="w-4 h-4"
                                          />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={!isGeneralEditing}
                                          className="flex size-8 items-center justify-center rounded hover:bg-[var(--color-bg-muted-alt)] text-[color:var(--color-text-secondary)] disabled:cursor-not-allowed disabled:opacity-50"
                                          aria-label="Copy"
                                        >
                                          <img
                                            src={CopyIcon}
                                            alt=""
                                            className="w-4 h-4"
                                          />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </>
                            )}
                          </div>
                        )}
                        {section === "team-members" && (
                          <div className="py-4">
                            {isGeneralEditing ? (
                              <ProjectTeamMembers
                                teamMembers={teamMembers}
                                onTeamMembersChange={setTeamMembers}
                              />
                            ) : (
                              <div className="grid grid-cols-1 gap-3">
                                {project.teamMembers.map((member) => (
                                  <div
                                    key={member.id}
                                    className="flex w-full min-w-0 items-center justify-between p-4 rounded-xl border border-[var(--color-border-default)]"
                                  >
                                    <div className="flex items-center gap-4">
                                      <div className="flex size-10 items-center justify-center rounded-full bg-[var(--color-bg-muted)] text-[13px] font-medium text-[color:var(--color-primary)]">
                                        {member.initials}
                                      </div>
                                      <div>
                                        <p className="text-[14px] font-medium text-[color:var(--color-text-primary)]">
                                          {member.name}
                                        </p>
                                        <p className="text-[12px] text-[color:var(--color-text-secondary)]">
                                          {member.email.toLowerCase()}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <div className="w-2 h-2 rounded-full bg-[var(--color-success)]" />
                                      <span className="text-[14px] text-[color:var(--color-text-primary)]">
                                        {tProject("detail?.actions?.available")}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                        {section === "policies" && (
                          <div className="py-4 text-[color:var(--color-text-secondary)]">
                            {tProject("detail?.messages?.noPolicyAvailable")}
                          </div>
                        )}
                        {section === "activity-log" && (
                          <ProjectActivityLog
                            projectId={projectId}
                            projectName={project?.title}
                            showTitle={false}
                            isReadOnly={isReadOnlyArchive}
                            refreshTrigger={activityLogRefreshKey}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </Fragment>
              );
            });
          })()
        )}
      </div>

      {/* Full-screen save overlay (same pattern as canvas project save) */}
      {isSaving &&
        isGeneralEditing &&
        createPortal(
          <div
            className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-bg-default"
            aria-busy="true"
            role="status"
            aria-label={tProject("detail?.aria?.updatingProject")}
          >
            <div className="flex flex-col items-center gap-4">
              <EllipseLoader size={102} speed={2} />
              <Typography
                variant="body-lg"
                className="text-[color:var(--color-text-primary)]"
              >
                {tProject("configurationTabs?.saving?.updatingProject")}
              </Typography>
            </div>
          </div>,
          document.body,
        )}

      {/* Floating footer with Save & Cancel when editing */}
      {isGeneralEditing &&
        createPortal(
          <div
            className="fixed bottom-0 left-0 right-0 z-[997] flex flex-col justify-end gap-3 px-6 py-4 bg-[var(--color-bg-white)] shadow-[var(--shadow-card)]"
            aria-label={tProject("detail?.aria?.editActions")}
          >
            {saveError && (
              <p
                className="text-[14px] text-[color:var(--color-danger)]"
                role="alert"
              >
                {saveError}
              </p>
            )}
            <div className="flex justify-end items-center gap-3">
              <button
                type="button"
                onClick={handleCancelEdits}
                className="h-10 px-6 rounded-full border border-[var(--color-border-default-alt)] bg-transparent text-[color:var(--color-text-primary)] text-[14px] font-medium hover:bg-[var(--color-bg-muted)] transition-colors"
              >
                {tProject("detail?.actions?.cancel")}
              </button>
              <button
                type="button"
                onClick={handleSaveEdits}
                disabled={isSaving}
                className="h-10 px-6 rounded-full text-white text-[14px] font-medium transition-opacity hover:opacity-95 disabled:opacity-60 shadow-[var(--shadow-md)]"
                style={{ background: "var(--gradient-reinvent)" }}
              >
                {isSaving ? t("saving") : t("save")}
              </button>
            </div>
          </div>,
          document.body,
        )}

      {favoriteToast && (
        <Toast
          title={favoriteToast.title}
          variant={favoriteToast.variant}
          onClose={() => setFavoriteToast(null)}
        />
      )}

      <DuplicateProjectNameDialog
        isOpen={showDuplicateNameModal}
        enteredName={duplicateEnteredName}
        suggestedName={duplicateSuggestedName}
        continueAction="saveAs"
        onEditName={() => {
          duplicateNameResolveRef.current?.(false);
          setShowDuplicateNameModal(false);
          requestAnimationFrame(() => {
            projectNameInputRef.current?.focus();
            projectNameInputRef.current?.select();
          });
        }}
        onContinue={() => {
          duplicateNameResolveRef.current?.(true);
          setShowDuplicateNameModal(false);
        }}
      />

      <ProjectDeleteConfirmationDialog
        isOpen={isProjectDeleteDialogOpen}
        projectName={projectDeleteTarget?.projectName}
        isDeleting={isDeletingProject}
        onCancel={closeProjectDeleteConfirmation}
        promptTitle={tDialog('archiveProject?.title')}
        promptDescription={tDialog('archiveProject?.description')}
        onConfirm={() => {
          void confirmProjectDelete();
        }}
      />
    </>
  );
}

function formatLastAccessed(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function getChatSessionDisplayTitle(
  title: string | null | undefined,
  fallback: string,
): string {
  const t = (title ?? "").trim();
  return t || fallback;
}

function ChatSessionCardIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      className="text-[color:var(--color-text-secondary)] shrink-0"
    >
      <path
        d="M2.5 6.66667C2.5 5.28595 2.5 4.59564 2.77248 4.06086C3.01217 3.59046 3.39462 3.20801 3.86502 2.96833C4.3998 2.69583 5.09987 2.69583 6.5 2.69583H13.5C14.9001 2.69583 15.6002 2.69583 16.135 2.96833C16.6054 3.20801 16.9878 3.59046 17.2275 4.06086C17.5 4.59564 17.5 5.28595 17.5 6.66667V14.1667C17.5 14.7667 17.5 15.0667 17.363 15.3017C17.2383 15.5152 17.0484 15.6828 16.8233 15.7799C16.5741 15.8875 16.2617 15.8875 15.6367 15.8875H10.8333L7.5 18.3333V15.8875H6.5C5.09987 15.8875 4.3998 15.8875 3.86502 15.615C3.39462 15.3753 3.01217 14.9929 2.77248 14.5225C2.5 13.9877 2.5 13.2974 2.5 11.9167V6.66667Z"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChatSessionsList({
  projectId,
  chatSessions,
  favoritedChatSessionIds,
  onChatSessionFavoriteToggle,
  readOnly,
}: {
  projectId: string;
  chatSessions: ProjectChatSessionInfo[];
  favoritedChatSessionIds: ReadonlySet<string>;
  onChatSessionFavoriteToggle: (
    session: ProjectChatSessionInfo,
  ) => void | Promise<void>;
  readOnly?: boolean;
}) {
  const { t: tProject } = useTranslation("project");
  const navigate = useNavigate();

  const handleOpenChat = useCallback(
    (chatId: string) => {
      navigate(ROUTE_PATHS.PLAYGROUND, {
        state: {
          sessionId: chatId,
          conversationTitle:
            chatSessions.find((session) => session.chat_id === chatId)?.title ??
            undefined,
          projectId,
          project_id: projectId,
          chatInitiator: "project-detail",
          isReadOnly: readOnly,
        },
      });
    },
    [chatSessions, navigate, projectId, readOnly],
  );

  if (!chatSessions || chatSessions.length === 0) {
    return (
      <div className="flex flex-col w-full border-t border-[var(--color-border-default)] px-6 py-12 text-center text-[color:var(--color-text-secondary)]">
        {tProject("detail?.messages?.noChatSessions")}
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full border-t border-[var(--color-border-default)]">
      {chatSessions.map((session, idx) => {
        const isChatSessionFavorite = favoritedChatSessionIds.has(
          session.chat_id,
        );

        return (
          <div
            key={session.chat_id}
            className={`flex h-[69px] min-h-[69px] items-center justify-between gap-4 px-6 ${idx > 0 ? "border-t border-[var(--color-border-default)]" : ""}`}
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-bg-muted)]">
                <ChatSessionCardIcon />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[15px] font-semibold leading-5 text-[color:var(--color-text-primary)]">
                  {getChatSessionDisplayTitle(
                    session.title,
                    tProject("detail?.messages?.chatTitleFallback"),
                  )}
                </h2>
                <div className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[color:var(--color-text-secondary)]">
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 14 14"
                    fill="none"
                    className="shrink-0"
                  >
                    <path
                      d="M4.667 1.167V3.5M9.333 1.167V3.5M1.75 5.833h10.5M2.333 6.417v5.833a1.167 1.167 0 001.167 1.167h6.667a1.167 1.167 0 001.167-1.167V6.417"
                      stroke="currentColor"
                      strokeWidth="1.17"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="font-medium text-[color:var(--color-text-primary)]">
                    {tProject("detail?.labels?.lastAccessed")}
                  </span>
                  <span>{formatLastAccessed(session.last_accessed)}</span>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {!readOnly && (
                <>
                  <button
                    type="button"
                    className="flex size-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] hover:bg-bg-muted disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label={
                      isChatSessionFavorite
                        ? tProject("detail?.aria?.chatFavoriteRemove")
                        : tProject("detail?.aria?.chatFavoriteAdd")
                    }
                    disabled={readOnly}
                    onClick={() => {
                      void onChatSessionFavoriteToggle(session);
                    }}
                  >
                    <img
                      src={
                        isChatSessionFavorite ? BookmarkCheckIcon : BookmarkIcon
                      }
                      className="w-4 h-4"
                      alt={
                        isChatSessionFavorite
                          ? tProject("detail?.aria?.chatFavoriteRemove")
                          : tProject("detail?.aria?.chatFavoriteAdd")
                      }
                    />
                  </button>
                  <button
                    type="button"
                    className="flex size-8 items-center justify-center rounded-lg border border-[var(--color-border-default)] hover:bg-bg-muted"
                    aria-label={tProject("detail?.aria?.moreOptions")}
                  >
                    <img src={DotsVerticalIcon} className="w-4 h-4" alt="" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => handleOpenChat(session.chat_id)}
                className="flex size-8 items-center justify-center rounded-lg text-white hover:opacity-90 transition-opacity"
                style={{ background: "var(--gradient-reinvent)" }}
                aria-label={tProject("detail?.aria?.openChat")}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M6 12L10 8L6 4"
                    stroke="currentColor"
                    strokeWidth="1.33"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
