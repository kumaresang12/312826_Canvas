  import { EllipseLoader, Toast } from '@reinvention-ai/canvas-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LuArrowDown,
  LuArrowRight,
  LuArrowUp,
  LuArrowUpDown,
  LuCheck,
  LuEllipsisVertical,
  LuEye,
  LuFileText,
  LuInfo,
  LuList,
  LuSearch,
  LuSlidersHorizontal,
  LuX,
  LuUndo2,
  LuRefreshCw,
} from 'react-icons/lu';
import { useLocation, useNavigate } from 'react-router-dom';

import {
  getJourneyTemplateDetails,
  useApproveJourneyTemplate,
  useCreateChatSession,
  useGetWorklistFilters,
  useListTemplateApproverWorklistTasks,
  useDenyJourneyTemplate,
  useListWorklistTasks,
  useUpdateWorklistTask,
  type TemplateApproverWorklistTaskItem,
  type WorklistTaskItem,
} from '../api/session-api';
import noActivityLogIcon from '../icons/No_activity_log.svg';
import { ROUTE_PATHS } from '../router/paths';
import { useTheme } from '../contexts/ThemeProvider';
import { useWorkspaceAllowedActions } from '../hooks/useWorkspaceAllowedActions';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';
import { ACTION_NAMES } from '../workspace/actionScopeMapping';
import TemplateRemovalDialog from './TemplateRemovalDialog';
import { useNotificationStore } from '../stores/notificationStore';

const LAZY_LOAD_STEP = 20;

// Keep TaskType values aligned with backend API values (e.g. "Provide Input")
type TaskType = 'Review' | 'Approve' | 'Provide Input';
type TaskStatus = 'Completed' | 'Mark as Completed';
type SortField = 'client' | 'projectTitle' | 'stepTask' | 'taskType';
type ApprovalSortField = 'templateName' | 'sourceType' | 'type' | 'createdBy' | 'createdOn' | 'status';
type WorklistSection = 'project_tasks' | 'approvals';

const sortFieldToApiField: Record<SortField, string> = {
  client: 'client_name',
  projectTitle: 'project_name',
  stepTask: 'step_name',
  taskType: 'task_type',
};
const approvalSortFieldToApiField = {
  templateName: 'template_name',
  sourceType: 'source_type',
  type: 'type',
  createdBy: 'created_by',
  createdOn: 'created_on',
  status: 'status',
} as const satisfies Record<ApprovalSortField, 'template_name' | 'source_type' | 'type' | 'created_by' | 'created_on' | 'status'>;
type SortDirection = 'asc' | 'desc';

interface WorklistItem {
  task_id: string;
  step_id:string;
  id: string;
  projectTitle: string;
  stepTask: string;
  client: string;
  taskType: TaskType;
  status: TaskStatus;
  journey_ids: string;
  projectId: string;
}

interface TemplateApprovalItem {
  taskId: string;
  templateId: string | null;
  templateName: string;
  sourceType: string;
  type: string;
  createdBy: string;
  createdOn: string;
  status: string;
  approverComments: string;
  creatorComments: string;
  taskType: string;
}

type ApprovalActionType = 'disable' | 'approve_removal' | 'reject_removal' | 're_enable';

const STATUS_REASON_OPTIONS: Record<ApprovalActionType, string[]> = {
  disable: ['Compliance issue', 'Outdated content', 'Business discontinued'],
  approve_removal: ['Creator requested removal', 'Deprecated template', 'Duplicate template'],
  reject_removal: ['Still in use', 'Not enough justification', 'Requires business approval'],
  re_enable: ['Business request', 'Issue resolved', 'Operational need'],
};

const normalizeTaskType = (taskType: string): TaskType => {
  const normalized = taskType?.trim().toLowerCase();

  if (normalized === 'approve') return 'Approve';
  if (normalized === 'provide input' || normalized === 'input required') return 'Provide Input';
  return 'Review';
};

const normalizeStatus = (status: string): TaskStatus => {
  const normalized = status?.trim().toLowerCase();
  return normalized === 'completed' ? 'Completed' : 'Mark as Completed';
};

const mapApiTaskToWorklistItem = (task: WorklistTaskItem): WorklistItem => ({
  task_id: task.task_id,
  id: task.chat_id,
  step_id:task.step_id,
  projectTitle: task.project_name,
  stepTask: task.step_name,
  client: task.client_name,
  taskType: normalizeTaskType(task.task_type),
  // Prefer `task_status` from API but fall back to `status` for backward compatibility
  status: normalizeStatus(task.task_status ?? task.status ?? ''),
  journey_ids: task.journey_id,
  projectId: task.project_id,
});

const mapApiTemplateApprovalToItem = (
  task: TemplateApproverWorklistTaskItem
): TemplateApprovalItem => ({
  taskId: task.task_id,
  templateId: task.template_id,
  templateName: task.template_name ?? '',
  sourceType: task.source_type ?? '-',
  type: task.type ?? '-',
  createdBy: task.created_by ?? '-',
  createdOn: task.created_on ?? '',
  status: task.status ?? '-',
  approverComments: task.approver_comments ?? '',
  creatorComments: task.creator_comments ?? '',
  taskType: task.task_type ?? '-',
});

const formatApprovalDate = (dateValue: string): string => {
  if (!dateValue) return '-';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '-';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
};

const getApprovalStatusClassName = (statusValue: string): string => {
  const normalized = statusValue.trim().toLowerCase().replace(/\s+/g, '_');
  if (normalized === 'published' || normalized === 'approved') {
    return 'bg-success-light text-success-text';
  }
  if (normalized === 'pending_approval') {
    return 'bg-warning-light text-warning-text';
  }
  if (normalized === 'pending_removal') {
    return 'bg-warning-light text-warning-text';
  }
  if (normalized === 'disabled') {
    return 'bg-bg-muted text-text-secondary';
  }
  if (normalized === 'rejected') {
    return 'bg-danger-light text-danger-text';
  }
  return 'bg-bg-muted text-text-secondary';
};

const normalizeApprovalStatus = (statusValue: string): string =>
  statusValue.trim().toLowerCase().replace(/\s+/g, '_');

const getStatusDisplayLabel = (statusValue: string): string => {
  const normalized = normalizeApprovalStatus(statusValue);
  if (!normalized) return '-';
  return normalized
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const getRequestTypeLabel = (statusValue: string): string => {
  const normalized = normalizeApprovalStatus(statusValue);
  if (normalized === 'pending_removal' || normalized === 'disabled') {
    return 'Removal';
  }
  return 'Approval';
};

const formatApprovalDateTime = (dateValue: string): string => {
  if (!dateValue) return '-';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '-';
  const datePart = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
  const timePart = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
  return `${datePart}, ${timePart}`;
};

const getApprovalIconButtonClassName = (statusValue: string, active = true): string => {
  const base = 'inline-flex h-7 w-7 items-center justify-center rounded-md border transition';
  if (!active) {
    return `${base} border-border-default bg-bg-muted text-text-secondary cursor-not-allowed opacity-60`;
  }

  return `${base} border-border-default bg-bg-white text-text-secondary hover:bg-bg-muted`;
};

const taskTypeDotColor: Record<TaskType, string> = {
  Review: 'bg-info',
  Approve: 'bg-danger',
  'Provide Input': 'bg-primary',
};

const statusClassName: Record<TaskStatus, string> = {
  Completed: 'bg-success-light text-success-text',
  'Mark as Completed': 'bg-bg-muted text-text-secondary',
};

const markAsCompletedButtonClassName =
  'inline-flex rounded-md border border-border-default bg-bg-white px-3 py-1 text-xs font-medium text-text-secondary transition hover:bg-bg-muted';

export default function WorklistView() {
  const navigate = useNavigate();
  const location = useLocation();
  const listWorklistTasks = useListWorklistTasks();
  const listTemplateApprovals = useListTemplateApproverWorklistTasks();
  const approveTemplate = useApproveJourneyTemplate();
  const getWorklistFilters = useGetWorklistFilters();
  const filterAreaRef = useRef<HTMLDivElement | null>(null);
  const [activeSection, setActiveSection] = useState<WorklistSection>(() =>
    new URLSearchParams(location.search).get('tab') === 'approvals'
      ? 'approvals'
      : 'project_tasks',
  );
  const [items, setItems] = useState<WorklistItem[]>([]);
  const [approvalItems, setApprovalItems] = useState<TemplateApprovalItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterClients, setFilterClients] = useState<string[]>([]);
  const [filterProjects, setFilterProjects] = useState<string[]>([]);
  const [filterTasks, setFilterTasks] = useState<TaskType[]>([]);
  const [apiTotal, setApiTotal] = useState(0);
  const [apiTotalTask, setApiTotalTask] = useState(0);
  const [approvalsTotal, setApprovalsTotal] = useState(0);
  const [apiOffset, setApiOffset] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [selectedProjects, setSelectedProjects] = useState<string[]>([]);
  const [selectedTasks, setSelectedTasks] = useState<TaskType[]>([]);
  const [selectedApprovalSourceTypes, setSelectedApprovalSourceTypes] = useState<string[]>([]);
  const [selectedApprovalCreatedBy, setSelectedApprovalCreatedBy] = useState<string[]>([]);
  const [selectedApprovalStatuses, setSelectedApprovalStatuses] = useState<string[]>([]);
  const [resultsPerPage, setResultsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [statusById, setStatusById] = useState<Record<string, TaskStatus>>({});
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [approvalSortField, setApprovalSortField] = useState<ApprovalSortField | null>(null);
  const [approvalSortDirection, setApprovalSortDirection] = useState<SortDirection>('asc');
  const [isApprovalSortMenuOpen, setIsApprovalSortMenuOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [toastMessage, setToastMessage] = useState<{ title: string; visible: boolean } | null>(
    null
  );
  const [approvalModalItem, setApprovalModalItem] = useState<TemplateApprovalItem | null>(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [isApprovingTemplate, setIsApprovingTemplate] = useState(false);
  const [rejectModalItem, setRejectModalItem] = useState<TemplateApprovalItem | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [isRejectingTemplate, setIsRejectingTemplate] = useState(false);
  const [removalDialogOpen, setRemovalDialogOpen] = useState(false);
  const [removalDialogMode, setRemovalDialogMode] = useState<"approve" | "reject">("approve");
  const [removalDialogItem, setRemovalDialogItem] = useState<TemplateApprovalItem | null>(null);
  const [isSubmittingRemovalDialog, setIsSubmittingRemovalDialog] = useState(false);
  const [actionModalItem, setActionModalItem] = useState<TemplateApprovalItem | null>(null);
  const [actionModalType, setActionModalType] = useState<ApprovalActionType | null>(null);
  const [actionComment, setActionComment] = useState('');
  const [actionReasons, setActionReasons] = useState<string[]>([]);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [openTaskMenuId, setOpenTaskMenuId] = useState<string | null>(null);
  const [openApprovalMenuId, setOpenApprovalMenuId] = useState<string | null>(null);
  const [approvalMenuItem, setApprovalMenuItem] = useState<TemplateApprovalItem | null>(null);
  const [approvalMenuPos, setApprovalMenuPos] = useState<{ top: number; left: number } | null>(null);
  const approvalMenuRef = useRef<HTMLDivElement | null>(null);
  const [commentsModalItem, setCommentsModalItem] = useState<TemplateApprovalItem | null>(null);
    const denyTemplate = useDenyJourneyTemplate();
  // Filters that have been committed to the API (set when Apply is clicked)
  const [appliedFilters, setAppliedFilters] = useState<{
    project_titles: string[];
    task_types: string[];
    clients: string[];
  }>({ project_titles: [], task_types: [], clients: [] });
  const [appliedApprovalFilters, setAppliedApprovalFilters] = useState<{
    source_types: string[];
    created_by: string[];
    statuses: string[];
  }>({ source_types: [], created_by: [], statuses: [] });
  // Map of project_name → project_id built from loaded tasks
  // (removed) project name → id map is no longer needed — backend accepts `project_titles`
  const lastProjectUpdate = useEntitySyncStore((s) => s.lastProjectUpdate);
  const createChatSession = useCreateChatSession();
  const patchWorklistTask = useUpdateWorklistTask();
  const [hasNewApprovals, setHasNewApprovals] = useState(false);
  const lastNotificationCountRef = useRef(0);
  const workspaceAllowedActions = useWorkspaceAllowedActions();
  const canManageTaskTemplates = workspaceAllowedActions.has(
    ACTION_NAMES.CAN_MANAGE_TASK_TEMPLATES,
  );

  const notifyTemplatePermissionDenied = useCallback(() => {
    setToastMessage({
      title: 'You do not have permission to manage templates.',
      visible: true,
    });
  }, []);

  useEffect(() => {
    setActiveSection(
      new URLSearchParams(location.search).get('tab') === 'approvals'
        ? 'approvals'
        : 'project_tasks',
    );
  }, [location.search]);

  // Listen for new approval notifications and show banner
  useEffect(() => {
    const isApproverUnread = (n: { status: string; type: string }) =>
      n.status === 'unread' &&
      (n.type === 'template_approval_requested' || n.type === 'template_removal_requested');

    // Seed ref with current count so existing notifications don't trigger the banner on mount
    lastNotificationCountRef.current = useNotificationStore
      .getState()
      .notifications.filter(isApproverUnread).length;

    const unsubscribe = useNotificationStore.subscribe((state) => {
      const count = state.notifications.filter(isApproverUnread).length;
      if (count > lastNotificationCountRef.current && activeSection === 'approvals') {
        setHasNewApprovals(true);
      }
      lastNotificationCountRef.current = count;
    });
    return () => unsubscribe();
  }, [activeSection]);

  const handleRefreshApprovals = async () => {
    setHasNewApprovals(false);
    setCurrentPage(1);
    setRetryCount((c) => c + 1);
  };

  // Debounce searchQuery → debouncedQuery (3 s); also fired immediately on Enter
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 2000);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [searchQuery]);

  useEffect(() => {
    let isCancelled = false;

    getWorklistFilters()
      .then((data) => {
        if (isCancelled) return;
        setFilterClients([...data.client_names].sort((a, b) => a.localeCompare(b)));
        setFilterProjects([...data.project_names].sort((a, b) => a.localeCompare(b)));
        setFilterTasks(
          data.task_types.map(normalizeTaskType).filter((t, i, arr) => arr.indexOf(t) === i)
        );
      })
      .catch((err) => {
        if (!isCancelled) console.error('Failed to fetch worklist filters:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [getWorklistFilters]);

  useEffect(() => {
    let isCancelled = false;

    listTemplateApprovals({ limit: 1, offset: 0 })
      .then((response) => {
        if (!isCancelled) {
          setApprovalsTotal(response.total);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          console.error('Failed to fetch approvals total:', err);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [listTemplateApprovals]);

  useEffect(() => {
    if (!lastProjectUpdate || lastProjectUpdate.kind !== 'renamed') return;
    const { projectId, project_name, previous_project_name } = lastProjectUpdate;
    setItems((prev) =>
      prev.map((item) =>
        item.projectId === projectId ? { ...item, projectTitle: project_name } : item
      )
    );
    if (previous_project_name) {
      setFilterProjects((prev) =>
        prev.map((n) => (n === previous_project_name ? project_name : n))
      );
      setSelectedProjects((prev) =>
        prev.map((n) => (n === previous_project_name ? project_name : n))
      );
    }
  }, [lastProjectUpdate]);

  

  const toggleRowStatus = async (taskId: string, projectTitle: string = "", status: string) => {
    try {
      const resp = await patchWorklistTask(taskId, {task_status: status});
      const respStatus = String(resp?.status ?? '').toLowerCase();

      if (respStatus === 'completed') {
        setStatusById((prev) => ({ ...prev, [taskId]: 'Completed' }));
        setToastMessage({ title: `${projectTitle} marked as completed`, visible: true });
      } else if (respStatus === 'pending') {
        setStatusById((prev) => ({ ...prev, [taskId]: 'Mark as Completed' }));
        setToastMessage({ title: `${projectTitle} marked as pending`, visible: true });
      } else {
        // API returned unexpected status — show it but don't change local status
        setToastMessage({ title: `Task status: ${resp?.status ?? 'unknown'}`, visible: true });
      }
    } catch (err) {
      console.error('Failed to update task status:', err);
      setToastMessage({ title: 'Unable to update worklist task. Please try again', visible: true });
    }
  };

  const toggleTaskFilter = (value: TaskType) => {
    setSelectedTasks((prev) => {
      const next = prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value];
      // Apply filter immediately to hit API
      setAppliedFilters((af) => ({ ...af, task_types: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const handleToggleClient = (client: string) => {
    setSelectedClients((prev) => {
      const next = prev.includes(client) ? prev.filter((c) => c !== client) : [...prev, client];
      setAppliedFilters((af) => ({ ...af, clients: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const handleToggleProject = (project: string) => {
    setSelectedProjects((prev) => {
      const next = prev.includes(project) ? prev.filter((p) => p !== project) : [...prev, project];
      setAppliedFilters((af) => ({ ...af, project_titles: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const clearFilters = () => {
    if (activeSection === 'approvals') {
      setSelectedApprovalSourceTypes([]);
      setSelectedApprovalCreatedBy([]);
      setSelectedApprovalStatuses([]);
      setAppliedApprovalFilters({ source_types: [], created_by: [], statuses: [] });
      setCurrentPage(1);
      return;
    }

    setSelectedClients([]);
    setSelectedProjects([]);
    setSelectedTasks([]);
    setAppliedFilters({ project_titles: [], task_types: [], clients: [] });
    setCurrentPage(1);
  };

  const handleApplyFilters = () => {
    // Apply selected project titles, clients and task types to the API payload
    // setAppliedFilters({
    //   project_titles: selectedProjects,
    //   task_types: selectedTasks,
    //   clients: selectedClients,
    // });
    // setCurrentPage(1);
    setIsFilterOpen(false);
  };

  const handleSort = (field: SortField) => {
    setCurrentPage(1);
    if (sortField === field) {
      setSortDirection((prevDirection) => (prevDirection === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleApprovalSort = (field: ApprovalSortField) => {
    setCurrentPage(1);
    if (approvalSortField === field) {
      setApprovalSortDirection((prevDirection) => (prevDirection === 'asc' ? 'desc' : 'asc'));
    } else {
      setApprovalSortField(field);
      setApprovalSortDirection('asc');
    }
  };

  const handleToggleApprovalSourceType = (value: string) => {
    setSelectedApprovalSourceTypes((prev) => {
      const next = prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value];
      setAppliedApprovalFilters((current) => ({ ...current, source_types: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const handleToggleApprovalCreatedBy = (value: string) => {
    setSelectedApprovalCreatedBy((prev) => {
      const next = prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value];
      setAppliedApprovalFilters((current) => ({ ...current, created_by: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const handleToggleApprovalStatus = (value: string) => {
    setSelectedApprovalStatuses((prev) => {
      const next = prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value];
      setAppliedApprovalFilters((current) => ({ ...current, statuses: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const toggleAllApprovalSourceTypes = () => {
    setSelectedApprovalSourceTypes((prev) => {
      const shouldSelectAll = prev.length !== approvalFilterSourceTypes.length;
      const next = shouldSelectAll ? [...approvalFilterSourceTypes] : [];
      setAppliedApprovalFilters((current) => ({ ...current, source_types: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const toggleAllApprovalCreatedBy = () => {
    setSelectedApprovalCreatedBy((prev) => {
      const shouldSelectAll = prev.length !== approvalFilterCreatedBy.length;
      const next = shouldSelectAll ? [...approvalFilterCreatedBy] : [];
      setAppliedApprovalFilters((current) => ({ ...current, created_by: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const toggleAllApprovalStatuses = () => {
    setSelectedApprovalStatuses((prev) => {
      const shouldSelectAll = prev.length !== approvalFilterStatuses.length;
      const next = shouldSelectAll ? [...approvalFilterStatuses] : [];
      setAppliedApprovalFilters((current) => ({ ...current, statuses: next }));
      setCurrentPage(1);
      return next;
    });
  };

  const isPendingApprovalStatus = (value: string): boolean => {
    const normalized = normalizeApprovalStatus(value);
    return normalized === 'pending_approval';
  };

  const isPublishedStatus = (value: string): boolean => normalizeApprovalStatus(value) === 'published';
  const isPendingRemovalStatus = (value: string): boolean => normalizeApprovalStatus(value) === 'pending_removal';
  const isRejectedStatus = (value: string): boolean => normalizeApprovalStatus(value) === 'rejected';
  const isDisabledStatus = (value: string): boolean => normalizeApprovalStatus(value) === 'disabled';

  const openTemplateLibrary = async (item: TemplateApprovalItem) => {
    if (!item.templateId) return;
    const templateId = item.templateId;

    setOpenApprovalMenuId(null);

    try {
      const details = await getJourneyTemplateDetails(templateId);
      const detailsAny = details as unknown as Record<string, unknown>;
      const normalizedStatus = String(
        detailsAny.status ?? details.template_status ?? item.status ?? ''
      );
      const chatIdFromTemplate =
        typeof details.chat_id === 'string' && details.chat_id.trim().length > 0
          ? details.chat_id.trim()
          : null;

      const templateContext = {
        templateId,
        templateName: details.template_name ?? item.templateName,
        templateStatus: getStatusDisplayLabel(normalizedStatus),
        creatorId: details.creator_id ?? null,
        approverId: details.approver_id ?? null,
        creatorName: details.creator_name ?? item.createdBy,
        createdAt:
          (typeof detailsAny.created_at === 'string' ? detailsAny.created_at : null) ??
          item.createdOn,
        templateDescription: details.template_description ?? undefined,
        visibility: details.visibility ?? undefined,
        sourceType: details.source_type ?? item.sourceType,
        role: details.role ?? undefined,
        industry: details.industry ?? undefined,
        isWorklistView: true,
        buyerPersona: Array.isArray(details.buyer_persona)
          ? (details.buyer_persona as Array<Record<string, unknown>>)
              .map((persona) => {
                const group = String(persona.group ?? '').trim();
                if (!group) return null;
                const cxo_level = Array.isArray(persona.cxo_level)
                  ? persona.cxo_level.map((value) => String(value))
                  : [];
                const vp_level = Array.isArray(persona.vp_level)
                  ? persona.vp_level.map((value) => String(value))
                  : [];
                return { group, cxo_level, vp_level };
              })
              .filter((value): value is { group: string; cxo_level: string[]; vp_level: string[] } => value !== null)
          : undefined,
        sourceChatId: chatIdFromTemplate ?? undefined,
        chatSessionType: details.chat_session_type ?? "template-noedit",
        approvedJourneyVersionId: details.approved_journey_version_id
      };

      const openTemplateInAppTab = (chatId: string) => {
        // Persist the template context keyed by chatId. AppShell reads
        // `template_ctx_${chatId}` when the active chat changes (tab switch).
        try {
          sessionStorage.setItem(
            `template_ctx_${chatId}`,
            JSON.stringify(templateContext),
          );
        } catch {
          // ignore quota / serialization issues
        }

        const onCanvasShell =
          window.location.pathname === ROUTE_PATHS.PLAYGROUND ||
          window.location.pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`);

        if (onCanvasShell) {
          // Open a new tab *inside* the current Canvas application (no new
          // browser tab). Canvas listens for this event and adds a doc tab
          // bound to the chat session, then selects it.
          window.dispatchEvent(
            new CustomEvent('open-chat-tab', {
              detail: {
                tabId: `chat-${chatId}`,
                chatSessionId: chatId,
                chatTitle: templateContext.templateName,
              },
            }),
          );
          return;
        }

        // Fallback: not on the playground yet — navigate into it (same tab) and
        // let AppShell hydrate the template view from state + sessionStorage.
        navigate(
          `${ROUTE_PATHS.PLAYGROUND}/${chatId}?viewTask=1&templateId=${encodeURIComponent(templateId)}`,
          {
            state: {
              sessionId: chatId,
              isViewTask: true,
              chatInitiator: 'journey-page',
              templateContext,
              templateDetailsFromApi: details,
            },
          },
        );
      };

      if (chatIdFromTemplate) {
        openTemplateInAppTab(chatIdFromTemplate);
        return;
      }

      const newSession = await createChatSession();
      openTemplateInAppTab(newSession.chat_id);
    } catch (err) {
      console.error('Failed to open template from worklist:', err);
      setToastMessage({
        title: err instanceof Error ? err.message : 'Unable to open template. Please try again',
        visible: true,
      });
    }
  };

  const openTemplateComments = (item: TemplateApprovalItem) => {
    setCommentsModalItem(item);
    setOpenApprovalMenuId(null);
  };

  const closeCommentsModal = () => {
    setCommentsModalItem(null);
  };

  const openApproveModal = (item: TemplateApprovalItem) => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!item.templateId || !isPendingApprovalStatus(item.status)) {
      return;
    }
    setApprovalComment('');
    setApprovalModalItem(item);
    setOpenApprovalMenuId(null);
  };

  const openRejectModal = (item: TemplateApprovalItem) => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!item.templateId) return;
    
    // Handle pending_removal with shared TemplateRemovalDialog
    if (isPendingRemovalStatus(item.status)) {
      setRemovalDialogMode("reject");
      setRemovalDialogItem(item);
      setRemovalDialogOpen(true);
      setOpenApprovalMenuId(null);
      return;
    }
    
    // Handle pending_approval with legacy modal (keep for backward compatibility)
    if (isPendingApprovalStatus(item.status)) {
      setRejectComment('');
      setRejectModalItem(item);
      setOpenApprovalMenuId(null);
    }
  };

  const closeApproveModal = () => {
    if (isApprovingTemplate) {
      return;
    }
    setApprovalModalItem(null);
    setApprovalComment('');
  };

  const closeRejectModal = () => {
    if (isRejectingTemplate) {
      return;
    }
    setRejectModalItem(null);
    setRejectComment('');
  };

  const openActionModal = (item: TemplateApprovalItem, type: ApprovalActionType) => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!item.templateId) return;
    setActionModalItem(item);
    setActionModalType(type);
    setActionComment('');
    setActionReasons([]);
    setOpenApprovalMenuId(null);
  };

  const closeActionModal = () => {
    if (isSubmittingAction) return;
    setActionModalItem(null);
    setActionModalType(null);
    setActionComment('');
    setActionReasons([]);
  };

  const toggleActionReason = (reason: string) => {
    setActionReasons((prev) =>
      prev.includes(reason) ? prev.filter((item) => item !== reason) : [...prev, reason]
    );
  };

  const handleRemovalDialogConfirm = async (reason: string) => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!removalDialogItem?.templateId) return;

    setIsSubmittingRemovalDialog(true);
    try {
      if (removalDialogMode === "approve") {
        await approveTemplate(removalDialogItem.templateId, { comment: reason });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === removalDialogItem.taskId
              ? { ...item, status: "disabled" }
              : item
          )
        );
        setToastMessage({
          title: `${removalDialogItem.templateName} removal approved.`,
          visible: true,
        });
      } else {
        await denyTemplate(removalDialogItem.templateId, { comment: reason });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === removalDialogItem.taskId
              ? { ...item, status: "published", approverComments: reason }
              : item
          )
        );
        setToastMessage({
          title: `${removalDialogItem.templateName} removal rejected.`,
          visible: true,
        });
      }
      setRemovalDialogOpen(false);
      setRemovalDialogItem(null);
    } catch (err) {
      console.error("Failed to process removal dialog action:", err);
      setToastMessage({
        title: err instanceof Error ? err.message : "Unable to process action. Please try again",
        visible: true,
      });
    } finally {
      setIsSubmittingRemovalDialog(false);
    }
  };

  const submitTemplateApproval = async () => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!approvalModalItem?.templateId) {
      return;
    }

    setIsApprovingTemplate(true);
    try {
      const trimmedComment = approvalComment.trim();
      await approveTemplate(approvalModalItem.templateId, {
        comment: trimmedComment.length > 0 ? trimmedComment : undefined,
      });

      setApprovalItems((prev) =>
        prev.map((item) =>
          item.taskId === approvalModalItem.taskId
            ? { ...item, status: 'published' }
            : item
        )
      );
      setToastMessage({
        title: `${approvalModalItem.templateName} is now live.`,
        visible: true,
      });
      setApprovalModalItem(null);
      setApprovalComment('');
    } catch (err) {
      console.error('Failed to approve template:', err);
      setToastMessage({
        title: err instanceof Error ? err.message : 'Unable to approve template. Please try again',
        visible: true,
      });
    } finally {
      setIsApprovingTemplate(false);
    }
  };

  const submitTemplateRejection = async () => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!rejectModalItem?.templateId) {
      return;
    }

    const trimmedComment = rejectComment.trim();
    if (!trimmedComment) {
      setToastMessage({ title: 'Rejection comment is required', visible: true });
      return;
    }

    setIsRejectingTemplate(true);
    try {
      await denyTemplate(rejectModalItem.templateId, { comment: trimmedComment });
      const isRemovalRejection = isPendingRemovalStatus(rejectModalItem.status);
      setApprovalItems((prev) =>
        prev.map((item) =>
          item.taskId === rejectModalItem.taskId
            ? { ...item, status: isRemovalRejection ? 'published' : 'rejected', approverComments: trimmedComment }
            : item
        )
      );
      setToastMessage({
        title: isRemovalRejection
          ? `${rejectModalItem.templateName} removal request was rejected.`
          : `${rejectModalItem.templateName} was rejected.`,
        visible: true,
      });
      setRejectModalItem(null);
      setRejectComment('');
    } catch (err) {
      console.error('Failed to reject template:', err);
      setToastMessage({
        title: err instanceof Error ? err.message : 'Unable to reject template. Please try again',
        visible: true,
      });
    } finally {
      setIsRejectingTemplate(false);
    }
  };

  const submitStatusAction = async () => {
    if (!canManageTaskTemplates) {
      notifyTemplatePermissionDenied();
      return;
    }
    if (!actionModalItem?.templateId || !actionModalType) {
      return;
    }

    const trimmedComment = actionComment.trim();
    const requiresComment =
      actionModalType === 'disable' ||
      actionModalType === 'reject_removal';
    const requiresReason = actionModalType === 'reject_removal';

    if (requiresReason && actionReasons.length === 0) {
      setToastMessage({ title: 'Please select at least one reason', visible: true });
      return;
    }
    if (requiresComment && trimmedComment.length === 0) {
      setToastMessage({ title: 'Comment is required for this action', visible: true });
      return;
    }

    setIsSubmittingAction(true);
    try {
      if (actionModalType === 'disable') {
        await approveTemplate(actionModalItem.templateId, {
          comment: trimmedComment,
        });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === actionModalItem.taskId ? { ...item, status: 'disabled' } : item
          )
        );
        setToastMessage({ title: `${actionModalItem.templateName} was disabled.`, visible: true });
      }

      if (actionModalType === 'approve_removal') {
        await approveTemplate(actionModalItem.templateId, {
          comment: trimmedComment,
        });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === actionModalItem.taskId ? { ...item, status: 'disabled' } : item
          )
        );
        setToastMessage({ title: `${actionModalItem.templateName} removal approved.`, visible: true });
      }

      if (actionModalType === 'reject_removal') {
        await denyTemplate(actionModalItem.templateId, { comment: trimmedComment });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === actionModalItem.taskId ? { ...item, status: 'published', approverComments: trimmedComment } : item
          )
        );
        setToastMessage({ title: `${actionModalItem.templateName} removal rejected.`, visible: true });
      }

      if (actionModalType === 're_enable') {
        await approveTemplate(actionModalItem.templateId, {
          comment: trimmedComment.length > 0 ? trimmedComment : undefined,
        });
        setApprovalItems((prev) =>
          prev.map((item) =>
            item.taskId === actionModalItem.taskId ? { ...item, status: 'published' } : item
          )
        );
        setToastMessage({ title: `${actionModalItem.templateName} was re-enabled.`, visible: true });
      }

      closeActionModal();
    } catch (err) {
      console.error('Failed to perform template action:', err);
      setToastMessage({
        title: err instanceof Error ? err.message : 'Unable to perform action. Please try again',
        visible: true,
      });
    } finally {
      setIsSubmittingAction(false);
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const fetchTasks = async () => {
      setIsLoading(true);
      setLoadError(null);

      try {
        const offset = (currentPage - 1) * resultsPerPage;
        if (activeSection === 'project_tasks') {
          const response = await listWorklistTasks({
            limit: resultsPerPage,
            offset,
            project_titles:
              appliedFilters.project_titles.length > 0 ? appliedFilters.project_titles : undefined,
            clients: appliedFilters.clients.length > 0 ? appliedFilters.clients : undefined,
            task_types: appliedFilters.task_types.length > 0 ? appliedFilters.task_types : undefined,
            q: debouncedQuery.length > 0 ? debouncedQuery : undefined,
            sort_by: sortField ? sortFieldToApiField[sortField] : undefined,
            sort_order: sortField ? sortDirection : undefined,
          });
          const mappedItems = response.tasks.map(mapApiTaskToWorklistItem);

          if (isCancelled) return;

          setItems(mappedItems);
          setApiTotalTask(response?.total_tasks ?? response.total ?? 0);
          setApiTotal(response.total);
          setApiOffset(response.offset);
          setStatusById(Object.fromEntries(mappedItems.map((item) => [item.task_id, item.status])));
        } else {
          const response = await listTemplateApprovals({
            limit: 100,
            offset: 0,
          });
          const mappedItems = response.tasks.map(mapApiTemplateApprovalToItem);

          if (isCancelled) return;

          setApprovalItems(mappedItems);
          setApprovalsTotal(response.total);
          setApiTotal(mappedItems.length);
          setApiOffset(0);
        }
      } catch (error) {
        if (isCancelled) return;

        console.error('Failed to fetch worklist tasks:', error);
        setLoadError(error instanceof Error ? error.message : 'Failed to load worklist tasks');
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetchTasks();

    return () => {
      isCancelled = true;
    };
  }, [
    activeSection,
    appliedFilters,
    currentPage,
    debouncedQuery,
    listTemplateApprovals,
    listWorklistTasks,
    resultsPerPage,
    retryCount,
    sortDirection,
    sortField,
  ]);

  // Use server-side filtering for both sections.
  const filteredItems = useMemo(() => items, [items]);
  const filteredApprovalItems = useMemo(() => {
    const keyword = debouncedQuery.trim().toLowerCase();

    const filtered = approvalItems.filter((item) => {
      const matchesKeyword =
        keyword.length === 0 ||
        [item.templateName, item.sourceType, item.type, item.createdBy, item.status]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(keyword));

      const matchesSourceType =
        appliedApprovalFilters.source_types.length === 0 ||
        appliedApprovalFilters.source_types.includes(item.sourceType);
      const matchesCreatedBy =
        appliedApprovalFilters.created_by.length === 0 ||
        appliedApprovalFilters.created_by.includes(item.createdBy);
      const matchesStatus =
        appliedApprovalFilters.statuses.length === 0 ||
        appliedApprovalFilters.statuses.includes(item.status);

      return matchesKeyword && matchesSourceType && matchesCreatedBy && matchesStatus;
    });

    const sorted = [...filtered];
    if (approvalSortField) {
      sorted.sort((left, right) => {
        const leftValue =
          approvalSortField === 'createdOn'
            ? new Date(left.createdOn || '').getTime() || 0
            : String(left[approvalSortField] ?? '').toLowerCase();
        const rightValue =
          approvalSortField === 'createdOn'
            ? new Date(right.createdOn || '').getTime() || 0
            : String(right[approvalSortField] ?? '').toLowerCase();

        if (leftValue < rightValue) {
          return approvalSortDirection === 'asc' ? -1 : 1;
        }
        if (leftValue > rightValue) {
          return approvalSortDirection === 'asc' ? 1 : -1;
        }
        return 0;
      });
    }

    const start = (currentPage - 1) * resultsPerPage;
    return sorted.slice(start, start + resultsPerPage);
  }, [
    approvalItems,
    appliedApprovalFilters.created_by,
    appliedApprovalFilters.source_types,
    appliedApprovalFilters.statuses,
    approvalSortDirection,
    approvalSortField,
    currentPage,
    debouncedQuery,
    resultsPerPage,
  ]);
  const totalFilteredApprovalItems = useMemo(() => {
    const keyword = debouncedQuery.trim().toLowerCase();

    return approvalItems.filter((item) => {
      const matchesKeyword =
        keyword.length === 0 ||
        [item.templateName, item.sourceType, item.type, item.createdBy, item.status]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(keyword));

      const matchesSourceType =
        appliedApprovalFilters.source_types.length === 0 ||
        appliedApprovalFilters.source_types.includes(item.sourceType);
      const matchesCreatedBy =
        appliedApprovalFilters.created_by.length === 0 ||
        appliedApprovalFilters.created_by.includes(item.createdBy);
      const matchesStatus =
        appliedApprovalFilters.statuses.length === 0 ||
        appliedApprovalFilters.statuses.includes(item.status);

      return matchesKeyword && matchesSourceType && matchesCreatedBy && matchesStatus;
    }).length;
  }, [
    approvalItems,
    appliedApprovalFilters.created_by,
    appliedApprovalFilters.source_types,
    appliedApprovalFilters.statuses,
    debouncedQuery,
  ]);
  const approvalFilterSourceTypes = useMemo(
    () =>
      [...new Set(approvalItems.map((item) => item.sourceType).filter((value) => value && value !== '-'))].sort(
        (left, right) => left.localeCompare(right)
      ),
    [approvalItems]
  );
  const approvalFilterCreatedBy = useMemo(
    () =>
      [...new Set(approvalItems.map((item) => item.createdBy).filter((value) => value && value !== '-'))].sort(
        (left, right) => left.localeCompare(right)
      ),
    [approvalItems]
  );
  const approvalFilterStatuses = useMemo(
    () =>
      [...new Set(approvalItems.map((item) => item.status).filter((value) => value && value !== '-'))].sort(
        (left, right) => left.localeCompare(right)
      ),
    [approvalItems]
  );
  const isAllSourceTypesSelected =
    approvalFilterSourceTypes.length > 0 &&
    selectedApprovalSourceTypes.length === approvalFilterSourceTypes.length;
  const isAllCreatedBySelected =
    approvalFilterCreatedBy.length > 0 &&
    selectedApprovalCreatedBy.length === approvalFilterCreatedBy.length;
  const isAllStatusesSelected =
    approvalFilterStatuses.length > 0 &&
    selectedApprovalStatuses.length === approvalFilterStatuses.length;
  const activeResultsCount =
    activeSection === 'project_tasks' ? filteredItems.length : filteredApprovalItems.length;

  const activeTotalItems = activeSection === 'project_tasks' ? apiTotal : totalFilteredApprovalItems;

  useEffect(() => {
    setCurrentPage(1);
  }, [resultsPerPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedQuery]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || isLoading || loadError) {
      return;
    }

    const canLoadMore = activeResultsCount < activeTotalItems;
    if (!canLoadMore) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (!entry?.isIntersecting) return;
        setResultsPerPage((prev) => Math.min(prev + LAZY_LOAD_STEP, activeTotalItems));
      },
      { root: null, rootMargin: '240px', threshold: 0 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeResultsCount, activeTotalItems, isLoading, loadError]);

  useEffect(() => {
    if (!isFilterOpen && !isApprovalSortMenuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        filterAreaRef.current &&
        event.target instanceof Node &&
        !filterAreaRef.current.contains(event.target)
      ) {
        setIsFilterOpen(false);
        setIsApprovalSortMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isFilterOpen, isApprovalSortMenuOpen]);

  const closeApprovalMenu = () => {
    setOpenApprovalMenuId(null);
    setApprovalMenuItem(null);
    setApprovalMenuPos(null);
  };

  useEffect(() => {
    if (!openApprovalMenuId) {
      return;
    }

    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        approvalMenuRef.current &&
        event.target instanceof Node &&
        !approvalMenuRef.current.contains(event.target)
      ) {
        closeApprovalMenu();
      }
    };

    const handleReposition = () => closeApprovalMenu();

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [openApprovalMenuId]);

  useEffect(() => {
    setCurrentPage(1);
    setIsFilterOpen(false);
    setIsApprovalSortMenuOpen(false);
  }, [activeSection]);

    

  const openTaskInPlayground = async (item: WorklistItem) => {
     let chatId = item?.id ?? "";
    try {
      if(chatId === ""){
      // 1) Create chat session for project
      const chatResp = await createChatSession({
        project_id: item.projectId,
        journey_ids: [item.journey_ids],
        created_from: 'worklist',
      });
      chatId = ((chatResp as { chat_id?: string })?.chat_id) ?? "";

      if (!chatId) {
        throw new Error('Missing chat_id from create chat response');
      }

      // 2) Patch the worklist task to attach the chat_id
      await patchWorklistTask(item.task_id, { chat_id: chatId });
      }
     
      // 3) Navigate to playground with new chat id
      navigate(ROUTE_PATHS.PLAYGROUND, {
        state: {
          sessionId: chatId,
          journey_ids: item.journey_ids ? [item.journey_ids] : [],
          project_id: item.projectId,
          projectId: item.projectId,
          task_id: item.task_id,
          step_id: item.step_id,
          step_name: item.stepTask,
          isViewTask: true,
          chatInitiator: 'journey-page',
        },
      });
    } catch (err) {
      console.error('Failed to create/link chat session:', err);
      setToastMessage({ title: 'Unable to open session. Please try again', visible: true });
    }
  };

  const openTaskMenu = (item: WorklistItem) => {
    setOpenTaskMenuId((prev) => (prev === item.task_id ? null : item.task_id));
  };

  return (
    <section className="h-full w-full overflow-auto bg-bg-default px-5 py-5 sm:px-6 lg:px-8">
      <div className="flex w-full min-w-0 flex-col gap-4">
        {hasNewApprovals && activeSection === 'approvals' && (
          <div className="flex items-center justify-center">
            <div className="inline-flex items-center gap-3 rounded-xl border border-[#a8d8d8] bg-[#f0fafa] px-4 py-2.5 shadow-sm">
              <LuInfo size={16} className="shrink-0 text-[#3ab5b5]" />
              <span className="text-sm text-text-primary">New tasks available. Refresh to view them</span>
              <button
                type="button"
                onClick={handleRefreshApprovals}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3ab5b5] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#2e9f9f]"
                aria-label="Refresh approvals"
              >
                <LuRefreshCw size={13} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        )}

        <header>
          <h1 className="text-[28px] font-normal text-text-primary">My Worklist</h1>
          <p className="text-sm leading-5 text-text-secondary">
            Tasks assigned to you across all projects
          </p>
        </header>

        <div ref={filterAreaRef} className="relative flex flex-wrap items-center gap-3">
          <label className="relative min-w-[280px] flex-1">
            <LuSearch
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (debounceTimerRef.current) {
                    clearTimeout(debounceTimerRef.current);
                  }
                  setDebouncedQuery(searchQuery.trim());
                }
              }}
              placeholder={
                activeSection === 'project_tasks'
                  ? 'Search projects or clients...'
                  : 'Search approvals...'
              }
              className="h-10 w-full rounded-lg border border-border-default bg-bg-white pl-9 pr-3 text-sm text-text-primary outline-none transition focus:border-primary"
            />
          </label>

          {activeSection === 'project_tasks' && (
            <>
              <button
                type="button"
                aria-label="Filter"
                onClick={() => setIsFilterOpen((prev) => !prev)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border bg-bg-white text-text-secondary transition hover:bg-bg-muted ${
                  isFilterOpen ? 'border-text-primary text-text-primary' : 'border-border-default'
                }`}
              >
                <LuSlidersHorizontal size={16} />
              </button>

              <div className="inline-flex overflow-hidden rounded-lg border border-border-default bg-bg-white">
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={true}
                  className="inline-flex h-10 w-10 items-center justify-center bg-bg-muted text-text-primary transition hover:bg-bg-hover"
                >
                  <LuList size={16} />
                </button>
              </div>
            </>
          )}

          {activeSection === 'approvals' && (
            <>
              <button
                type="button"
                aria-label="Filter approvals"
                onClick={() => setIsFilterOpen((prev) => !prev)}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border bg-bg-white text-text-secondary transition hover:bg-bg-muted ${
                  isFilterOpen ? 'border-text-primary text-text-primary' : 'border-border-default'
                }`}
              >
                <LuSlidersHorizontal size={16} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  aria-label="Sort approvals"
                  onClick={() => setIsApprovalSortMenuOpen((prev) => !prev)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-border-default bg-bg-white text-text-secondary transition hover:bg-bg-muted"
                >
                  <LuArrowUpDown size={16} />
                </button>

                {isApprovalSortMenuOpen && (
                  <div className="absolute right-0 top-12 z-50 w-44 rounded-md border border-border-default bg-bg-white py-1 shadow-dropdown">
                    <p className="border-b border-border-default px-3 py-2 text-xs font-medium text-text-primary">
                      Sort by
                    </p>
                    <button
                      type="button"
                      className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                      onClick={() => {
                        setApprovalSortField('createdOn');
                        setApprovalSortDirection('desc');
                        setCurrentPage(1);
                        setIsApprovalSortMenuOpen(false);
                      }}
                    >
                      Newest First
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                      onClick={() => {
                        setApprovalSortField('createdOn');
                        setApprovalSortDirection('asc');
                        setCurrentPage(1);
                        setIsApprovalSortMenuOpen(false);
                      }}
                    >
                      Oldest First
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {activeSection === 'project_tasks' && isFilterOpen && (
            <div className="absolute right-0 top-14 z-50 w-full max-w-[700px] rounded-2xl border border-border-default bg-bg-white p-6 shadow-dropdown">
              <h3 className="text-h3 font-normal text-text-primary">Filters</h3>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="md:pr-5 md:border-r md:border-border-default">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    CLIENT
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterClients.map((client) => (
                      <label
                        key={client}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                            <input
                              type="checkbox"
                              checked={selectedClients.includes(client)}
                              onChange={() => handleToggleClient(client)}
                              className="sr-only"
                            />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedClients.includes(client)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedClients.includes(client) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{client}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="md:px-5 md:border-r md:border-border-default">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    PROJECT
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterProjects.map((project) => (
                      <label
                        key={project}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                        <input
                          type="checkbox"
                          checked={selectedProjects.includes(project)}
                          onChange={() => handleToggleProject(project)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedProjects.includes(project)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedProjects.includes(project) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{project}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="md:pl-5">
                  <p className="text-[12px] font-normal uppercase tracking-wide text-text-secondary">
                    TASK
                  </p>
                  <div className="mt-3 max-h-52 space-y-2 overflow-auto pr-2">
                    {filterTasks.map((task) => (
                      <label
                        key={task}
                        className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary"
                      >
                        <input
                          type="checkbox"
                          checked={selectedTasks.includes(task)}
                          onChange={() => toggleTaskFilter(task)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedTasks.includes(task)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedTasks.includes(task) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path
                                d="M1 4L4 7L10 1"
                                stroke="white"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{task}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-border-default pt-5">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-body-md font-medium text-text-primary transition hover:text-text-secondary"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={handleApplyFilters}
                  className="rounded-md bg-reinvent-gradient px-6 py-2 text-body-md font-medium text-text-inverse"
                >
                  Apply
                </button>
              </div>
            </div>
          )}

          {activeSection === 'approvals' && isFilterOpen && (
            <div className="absolute right-0 top-14 z-50 flex max-h-[min(740px,calc(100vh-140px))] w-full max-w-[360px] flex-col rounded-xl border border-border-default bg-bg-white p-4 shadow-dropdown">
              <p className="text-[12px] font-medium uppercase tracking-wide text-text-secondary">Select Filters</p>

              <label className="relative mt-3 block">
                <LuSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                <input
                  type="text"
                  value=""
                  readOnly
                  placeholder="Search"
                  className="h-10 w-full rounded-lg border border-border-default bg-bg-white pl-9 pr-3 text-sm text-text-primary outline-none"
                />
              </label>

              <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
                <div>
                  <label className="flex cursor-pointer items-center gap-2 text-body-md font-medium text-text-primary">
                    <input
                      type="checkbox"
                      checked={isAllSourceTypesSelected}
                      onChange={toggleAllApprovalSourceTypes}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                        isAllSourceTypesSelected
                          ? 'border-accent-teal bg-accent-teal'
                          : 'border-[#cfcfcf] bg-bg-white'
                      }`}
                    >
                      {isAllSourceTypesSelected && (
                        <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                          <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span>Source type ({selectedApprovalSourceTypes.length})</span>
                  </label>
                  <div className="mt-2 space-y-2 pl-7">
                    {approvalFilterSourceTypes.map((value) => (
                      <label key={value} className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary">
                        <input
                          type="checkbox"
                          checked={selectedApprovalSourceTypes.includes(value)}
                          onChange={() => handleToggleApprovalSourceType(value)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedApprovalSourceTypes.includes(value)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedApprovalSourceTypes.includes(value) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{value}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="flex cursor-pointer items-center gap-2 text-body-md font-medium text-text-primary">
                    <input
                      type="checkbox"
                      checked={isAllCreatedBySelected}
                      onChange={toggleAllApprovalCreatedBy}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                        isAllCreatedBySelected
                          ? 'border-accent-teal bg-accent-teal'
                          : 'border-[#cfcfcf] bg-bg-white'
                      }`}
                    >
                      {isAllCreatedBySelected && (
                        <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                          <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span>Created by ({selectedApprovalCreatedBy.length})</span>
                  </label>
                  <div className="mt-2 space-y-2 pl-7">
                    {approvalFilterCreatedBy.map((value) => (
                      <label key={value} className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary">
                        <input
                          type="checkbox"
                          checked={selectedApprovalCreatedBy.includes(value)}
                          onChange={() => handleToggleApprovalCreatedBy(value)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedApprovalCreatedBy.includes(value)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedApprovalCreatedBy.includes(value) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{value}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="flex cursor-pointer items-center gap-2 text-body-md font-medium text-text-primary">
                    <input
                      type="checkbox"
                      checked={isAllStatusesSelected}
                      onChange={toggleAllApprovalStatuses}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                        isAllStatusesSelected
                          ? 'border-accent-teal bg-accent-teal'
                          : 'border-[#cfcfcf] bg-bg-white'
                      }`}
                    >
                      {isAllStatusesSelected && (
                        <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                          <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span>Status ({selectedApprovalStatuses.length})</span>
                  </label>
                  <div className="mt-2 space-y-2 pl-7">
                    {approvalFilterStatuses.map((value) => (
                      <label key={value} className="flex cursor-pointer items-center gap-3 text-body-md text-text-primary">
                        <input
                          type="checkbox"
                          checked={selectedApprovalStatuses.includes(value)}
                          onChange={() => handleToggleApprovalStatus(value)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                            selectedApprovalStatuses.includes(value)
                              ? 'border-accent-teal bg-accent-teal'
                              : 'border-[#cfcfcf] bg-bg-white'
                          }`}
                        >
                          {selectedApprovalStatuses.includes(value) && (
                            <svg width="11" height="8" viewBox="0 0 11 8" fill="none">
                              <path d="M1 4L4 7L10 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                        <span className="leading-6">{getStatusDisplayLabel(value)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-default pt-4">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-body-md font-medium text-text-primary transition hover:text-text-secondary"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={handleApplyFilters}
                  className="rounded-md bg-reinvent-gradient px-6 py-2 text-body-md font-medium text-text-inverse"
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-8 border-b border-border-default pb-0">
          <button
            type="button"
            onClick={() => setActiveSection('project_tasks')}
            className={`relative pb-3 text-sm transition-colors ${
              activeSection === 'project_tasks'
                ? 'font-bold text-text-primary'
                : 'font-normal text-text-secondary hover:text-text-primary'
            }`}
          >
            Project Tasks
            <span className="ml-2 rounded-full bg-bg-muted px-2 py-0.5 text-xs text-text-secondary">
              {apiTotalTask}
            </span>
            {activeSection === 'project_tasks' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-teal" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('approvals')}
            className={`relative pb-3 text-sm transition-colors ${
              activeSection === 'approvals'
                ? 'font-bold text-text-primary'
                : 'font-normal text-text-secondary hover:text-text-primary'
            }`}
          >
            Approvals
            <span className="ml-2 rounded-full bg-bg-muted px-2 py-0.5 text-xs text-text-secondary">
              {approvalsTotal}
            </span>
            {activeSection === 'approvals' && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent-teal" />
            )}
          </button>
        </div>

        {activeSection === 'project_tasks' && !isLoading && !loadError && apiTotalTask === 0 ? (
          <div className="flex grow items-center justify-center py-40">
            <div className="text-center">
              <img
                src={noActivityLogIcon}
                alt="No tasks"
                width={80}
                height={80}
                className="mb-6 mx-auto"
              />
              <h2 className="text-[20px] font-semibold text-text-primary">No tasks assigned yet!</h2>
              <p className="mt-2 text-sm text-text-secondary">You don&apos;t have any task assigned right now.</p>
            </div>
          </div>
        ) : (
          <>
        <div className="overflow-x-auto scrollbar-thin pb-4">
          <div className="min-w-[980px] align-top">
            <div className="overflow-hidden rounded-t-xl border border-border-default border-b-0 bg-bg-white">
              {activeSection === 'project_tasks' ? (
                <table className="w-full table-auto border-collapse">
                  <colgroup>
                    <col className="min-w-[180px]" />
                    <col className="min-w-[220px]" />
                    <col className="min-w-[260px]" />
                    <col className="min-w-[150px]" />
                    <col className="min-w-[120px]" />
                    <col className="min-w-[60px]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-border-default bg-bg-white text-left">
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleSort('client')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Client
                          {sortField === 'client' ? (
                            sortDirection === 'asc' ? (
                              <LuArrowUp size={13} />
                            ) : (
                              <LuArrowDown size={13} />
                            )
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleSort('projectTitle')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Project
                          {sortField === 'projectTitle' ? (
                            sortDirection === 'asc' ? (
                              <LuArrowUp size={13} />
                            ) : (
                              <LuArrowDown size={13} />
                            )
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleSort('stepTask')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Step
                          {sortField === 'stepTask' ? (
                            sortDirection === 'asc' ? (
                              <LuArrowUp size={13} />
                            ) : (
                              <LuArrowDown size={13} />
                            )
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleSort('taskType')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Task
                          {sortField === 'taskType' ? (
                            sortDirection === 'asc' ? (
                              <LuArrowUp size={13} />
                            ) : (
                              <LuArrowDown size={13} />
                            )
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        Status
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-normal tracking-wide text-text-secondary">
                        &nbsp;
                      </th>
                    </tr>
                  </thead>
                </table>
              ) : (
                <table className="w-full table-fixed border-collapse">
                  <colgroup>
                    <col className="w-[240px]" />
                    <col className="w-[140px]" />
                    <col className="w-[160px]" />
                    <col className="w-[160px]" />
                    <col className="w-[130px]" />
                    <col className="w-[150px]" />
                    <col className="w-[90px]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-border-default bg-bg-white text-left">
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('templateName')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Name
                          {approvalSortField === 'templateName' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('sourceType')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Source Type
                          {approvalSortField === 'sourceType' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('type')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Request Type
                          {approvalSortField === 'type' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('createdBy')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Created by
                          {approvalSortField === 'createdBy' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('createdOn')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Created on
                          {approvalSortField === 'createdOn' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">
                        <button
                          type="button"
                          onClick={() => handleApprovalSort('status')}
                          className="inline-flex items-center gap-1 transition hover:text-text-primary"
                        >
                          Status
                          {approvalSortField === 'status' ? (
                            approvalSortDirection === 'asc' ? <LuArrowUp size={13} /> : <LuArrowDown size={13} />
                          ) : (
                            <LuArrowUpDown size={13} />
                          )}
                        </button>
                      </th>
                      <th className="px-4 py-3 text-xs font-bold tracking-wide text-text-secondary">Action</th>
                    </tr>
                  </thead>
                </table>
              )}
            </div>

            <div className="min-h-[260px] overflow-visible rounded-b-xl border border-border-default border-t-0 bg-bg-white">
            {/* ── Loading state ── */}
            {isLoading && (
              <div className="flex flex-col items-center justify-center py-20">
                <EllipseLoader />
              </div>
            )}

            {/* ── Error state ── */}
            {!isLoading && loadError && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <svg
                  width="48"
                  height="48"
                  viewBox="0 0 48 48"
                  fill="none"
                  className="mb-4 text-text-secondary"
                >
                  <path
                    d="M24 4L44 40H4L24 4Z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  <line x1="24" y1="18" x2="24" y2="28" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="24" cy="33" r="1.5" fill="currentColor" />
                </svg>
                <p className="text-[15px] font-semibold text-text-primary">Error</p>
                <p className="mt-1 text-sm text-text-secondary">Unable to load tasks. Please try again.</p>
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="mt-4 rounded-md border border-border-default bg-bg-white px-5 py-2 text-sm font-medium text-text-primary transition hover:bg-bg-muted"
                >
                  Retry
                </button>
              </div>
            )}

            {/* ── Empty state ── */}
            {!isLoading &&
              !loadError &&
              activeSection === 'project_tasks' &&
              filteredItems.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                {debouncedQuery.length > 0 || searchQuery.trim().length > 0 ? (
                  <>
                   <img
                            src={noActivityLogIcon}
                            alt="No tasks"
                            width={80}
                            height={80}
                            className="mb-6 mx-auto"
                          />
                    <p className="text-[15px] font-semibold text-text-primary">No results found!</p>
                    <p className="mt-1 text-sm text-text-secondary">
                      We couldn&apos;t find any results for &apos;{debouncedQuery || searchQuery.trim()}&apos;
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-text-secondary">No tasks pending</p>
                )}
              </div>
            )}
            {!isLoading &&
              !loadError &&
              activeSection === 'approvals' &&
              filteredApprovalItems.length === 0 && (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <img
                  src={noActivityLogIcon}
                  alt="No approvals"
                  width={80}
                  height={80}
                  className="mb-6 mx-auto"
                />
                <p className="text-[15px] font-semibold text-text-primary">No approvals found</p>
                <p className="mt-1 text-sm text-text-secondary">
                  {debouncedQuery.length > 0 || searchQuery.trim().length > 0
                    ? `We couldn\'t find any results for '${debouncedQuery || searchQuery.trim()}'`
                    : 'No template approval tasks are assigned to you right now.'}
                </p>
              </div>
            )}

            {/* ── Data table ── */}
            {!isLoading &&
              !loadError &&
              activeSection === 'project_tasks' &&
              filteredItems.length > 0 && (
              <table className="w-full table-auto border-collapse">
                <colgroup>
                  <col className="min-w-[180px]" />
                  <col className="min-w-[220px]" />
                  <col className="min-w-[260px]" />
                  <col className="min-w-[150px]" />
                  <col className="min-w-[120px]" />
                  <col className="min-w-[60px]" />
                </colgroup>
                <tbody className="bg-bg-white">
                  {filteredItems.map((item) => (
                    <tr
                      key={item.task_id}
                      className="group border-b border-border-default last:border-b-0"
                    >
                      {(() => {
                        const effectiveStatus = statusById[item.task_id] ?? item.status;

                        return (
                          <>
                            <td className="px-4 py-3 text-sm font-normal text-text-primary">
                              {item.client}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-secondary whitespace-normal break-words">
                              {item.projectTitle}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-secondary whitespace-normal break-words">
                              {item.stepTask}
                            </td>
                            <td className="px-4 py-3 text-sm text-text-primary">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${taskTypeDotColor[item.taskType]}`}
                                />
                                {item.taskType}
                              </span>
                            </td>
                            <td className="py-3">
                              {effectiveStatus === 'Mark as Completed' ? (
                                <button
                                  type="button"
                                  onClick={() => toggleRowStatus(item.task_id, item.projectTitle, 'completed')}
                                  className={markAsCompletedButtonClassName}
                                >
                                  Mark as Completed
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleRowStatus(item.task_id, item.projectTitle, 'pending')}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition hover:opacity-85 ${statusClassName[effectiveStatus]}`}
                                >
                                  {effectiveStatus}
                                  <LuUndo2 size={12} />
                                </button>
                              )}
                            </td>
                            <td className="relative z-20 px-4 py-3">
                              <div className="relative flex items-center justify-end gap-2 text-text-secondary">
                                <button
                                  type="button"
                                  aria-label={`Open ${item.projectTitle}`}
                                  onClick={() => {
                                    setOpenTaskMenuId(null);
                                    openTaskInPlayground(item);
                                  }}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-reinvent-gradient text-text-inverse opacity-0 transition hover:bg-bg-muted group-hover:opacity-100 focus-visible:opacity-100"
                                >
                                  <LuArrowRight size={14} />
                                </button>

                                <button
                                  type="button"
                                  aria-label={`Open actions for ${item.projectTitle}`}
                                  onClick={() => openTaskMenu(item)}
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-default text-text-secondary transition hover:bg-bg-muted"
                                >
                                  <LuEllipsisVertical size={14} />
                                </button>

                                {openTaskMenuId === item.task_id && (
                                  <div className="absolute bottom-9 right-0 z-50 w-40 rounded-md border border-border-default bg-bg-white py-1 shadow-dropdown">
                                    <button
                                      type="button"
                                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                                      onClick={() => {
                                        setOpenTaskMenuId(null);
                                        openTaskInPlayground(item);
                                      }}
                                    >
                                      <LuEye size={13} />
                                      View
                                    </button>
                                    <button
                                      type="button"
                                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                                      onClick={() => {
                                        setOpenTaskMenuId(null);
                                        toggleRowStatus(
                                          item.task_id,
                                          item.projectTitle,
                                          effectiveStatus === 'Mark as Completed' ? 'completed' : 'pending'
                                        );
                                      }}
                                    >
                                      <LuUndo2 size={13} />
                                      {effectiveStatus === 'Mark as Completed' ? 'Mark as Completed' : 'Undo completion'}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </>
                        );
                      })()}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {!isLoading &&
              !loadError &&
              activeSection === 'approvals' &&
              filteredApprovalItems.length > 0 && (
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[240px]" />
                  <col className="w-[140px]" />
                  <col className="w-[160px]" />
                  <col className="w-[160px]" />
                  <col className="w-[130px]" />
                  <col className="w-[150px]" />
                  <col className="w-[90px]" />
                </colgroup>
                <tbody className="bg-bg-white">
                  {filteredApprovalItems.map((item) => (
                    <tr key={item.taskId} className="group border-b border-border-default last:border-b-0">
                      <td className="px-4 py-3 text-sm font-normal text-text-primary truncate" title={item.templateName}>{item.templateName}</td>
                      <td className="px-4 py-3 text-sm text-text-secondary truncate">{item.sourceType}</td>
                      <td className="px-4 py-3 text-sm text-text-secondary truncate">{item.type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}</td>
                      <td className="px-4 py-3 text-sm text-text-secondary truncate" title={item.createdBy}>{item.createdBy}</td>
                      <td className="px-4 py-3 text-sm text-text-secondary">{formatApprovalDate(item.createdOn)}</td>
                      <td className="relative z-20 px-4 py-3">
                        <span
                          className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ${getApprovalStatusClassName(item.status)}`}
                        >
                          {getStatusDisplayLabel(item.status) || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="relative flex items-center justify-end gap-1.5">
                          {isPendingApprovalStatus(item.status) && (
                            <button
                              type="button"
                              className={getApprovalIconButtonClassName(item.status, true)}
                              aria-label={`Approve ${item.templateName}`}
                              disabled={!item.templateId || !canManageTaskTemplates}
                              onClick={() => openApproveModal(item)}
                            >
                              <LuCheck size={14} />
                            </button>
                          )}

                          {isPendingRemovalStatus(item.status) && (
                            <button
                              type="button"
                              className={getApprovalIconButtonClassName(item.status, true)}
                              aria-label={`Approve removal for ${item.templateName}`}
                              disabled={!item.templateId || !canManageTaskTemplates}
                              onClick={() => openActionModal(item, 'approve_removal')}
                            >
                              <LuCheck size={14} />
                            </button>
                          )}

                          {isPublishedStatus(item.status) && (
                            <button
                              type="button"
                              className={getApprovalIconButtonClassName(item.status, false)}
                              aria-label="Approved"
                              disabled
                            >
                              <LuCheck size={14} />
                            </button>
                          )}

                          {isRejectedStatus(item.status) && (
                            <button
                              type="button"
                              className={getApprovalIconButtonClassName(item.status, true)}
                              aria-label={`View rejection details for ${item.templateName}`}
                              onClick={() => openTemplateComments(item)}
                            >
                              <LuFileText size={14} />
                            </button>
                          )}

                          {isDisabledStatus(item.status) && (
                            <button
                              type="button"
                              className={getApprovalIconButtonClassName(item.status, true)}
                              aria-label={`Re-enable ${item.templateName}`}
                              disabled={!canManageTaskTemplates}
                              onClick={() => openActionModal(item, 're_enable')}
                            >
                              <LuRefreshCw size={14} />
                            </button>
                          )}

                          <button
                            type="button"
                            aria-label="Open actions menu"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border-default text-text-secondary transition hover:bg-bg-muted"
                            onClick={(e) => {
                              if (openApprovalMenuId === item.taskId) {
                                closeApprovalMenu();
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const menuWidth = 176; // w-44
                              const estimatedHeight = 180;
                              const openUpward =
                                rect.bottom + estimatedHeight > window.innerHeight;
                              setApprovalMenuPos({
                                top: openUpward
                                  ? rect.top - estimatedHeight - 4
                                  : rect.bottom + 4,
                                left: Math.max(8, rect.right - menuWidth),
                              });
                              setApprovalMenuItem(item);
                              setOpenApprovalMenuId(item.taskId);
                            }}
                          >
                            <LuEllipsisVertical size={14} />
                          </button>

                          <button
                            type="button"
                            aria-label={`View ${item.templateName}`}
                            disabled={!item.templateId}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-reinvent-gradient text-text-inverse opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 disabled:pointer-events-none disabled:opacity-0"
                            onClick={() => openTemplateLibrary(item)}
                          >
                            <LuArrowRight size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            </div>
          </div>
        </div>

        {approvalModalItem && createPortal(
          <div className="fixed inset-0 z-modal-backdrop flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-[560px] rounded-xl border border-border-default bg-bg-white shadow-dropdown">
              <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
                <h3 className="text-base font-semibold text-text-primary">Template Approval</h3>
                <button
                  type="button"
                  onClick={closeApproveModal}
                  disabled={isApprovingTemplate}
                  className="flex size-6 items-center justify-center text-text-secondary transition hover:text-text-primary disabled:opacity-40"
                >
                  ×
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">

                <div>
                  <label className="mb-2 block text-sm font-medium text-text-primary">Name</label>
                  <input
                    value={approvalModalItem.templateName}
                    readOnly
                    className="h-10 w-full rounded-md border border-border-default bg-bg-muted px-3 text-sm text-text-primary"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-text-primary">
                    Reason (Optional)
                  </label>
                  <textarea
                    value={approvalComment}
                    onChange={(event) => setApprovalComment(event.target.value)}
                    placeholder="Enter optional approval comment"
                    rows={4}
                    className="w-full rounded-md border border-border-default bg-bg-white px-3 py-2 text-sm text-text-primary outline-none transition focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-border-default px-5 py-4">
                <button
                  type="button"
                  onClick={closeApproveModal}
                  disabled={isApprovingTemplate}
                  className="rounded-md border border-border-default bg-bg-white px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-bg-muted disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitTemplateApproval}
                  disabled={isApprovingTemplate || !canManageTaskTemplates}
                  className="rounded-md bg-reinvent-gradient px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40"
                >
                  {isApprovingTemplate ? 'Approving...' : 'Proceed to Approval'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {rejectModalItem && createPortal(
          <div className="fixed inset-0 z-modal-backdrop flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-[560px] rounded-xl border border-border-default bg-bg-white shadow-dropdown">
              <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
                <h3 className="text-base font-semibold text-text-primary">Template Removal</h3>
                <button
                  type="button"
                  onClick={closeRejectModal}
                  disabled={isRejectingTemplate}
                  className="flex size-6 items-center justify-center text-text-secondary transition hover:text-text-primary disabled:opacity-40"
                >
                  ×
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-text-primary">Name</label>
                  <input
                    value={rejectModalItem.templateName}
                    readOnly
                    className="h-10 w-full rounded-md border border-border-default bg-bg-muted px-3 text-sm text-text-primary"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-text-primary">
                    Reason
                  </label>
                  <textarea
                    value={rejectComment}
                    onChange={(event) => setRejectComment(event.target.value)}
                    placeholder="Enter reason for rejection"
                    rows={4}
                    className="w-full rounded-md border border-border-default bg-bg-white px-3 py-2 text-sm text-text-primary outline-none transition focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-border-default px-5 py-4">
                <button
                  type="button"
                  onClick={closeRejectModal}
                  disabled={isRejectingTemplate}
                  className="rounded-md border border-border-default bg-bg-white px-4 py-2 text-sm font-medium text-text-primary transition hover:bg-bg-muted disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitTemplateRejection}
                  disabled={
                    isRejectingTemplate ||
                    !rejectComment.trim() ||
                    !canManageTaskTemplates
                  }
                  className="rounded-md bg-reinvent-gradient px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-40"
                >
                  {isRejectingTemplate ? 'Processing...' : 'Proceed to Rejection'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {commentsModalItem && createPortal(
          <div className="fixed inset-0 z-modal-backdrop flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-[560px] rounded-xl border border-border-default bg-bg-white shadow-dropdown">
              <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
                <h3 className="text-base font-semibold text-text-primary">View Comments</h3>
                <button
                  type="button"
                  onClick={closeCommentsModal}
                  className="rounded-md p-1.5 text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                >
                  <LuX size={18} />
                </button>
              </div>

              <div className="space-y-4 px-5 pb-6 pt-4">
                {commentsModalItem.creatorComments && (
                  <div>
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E94B3C] text-xs font-semibold text-white">
                        C
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-medium text-text-primary">{commentsModalItem.createdBy}</p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Reason:</span>{' '}
                          {commentsModalItem.creatorComments}
                        </p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Request Type:</span>{' '}
                          {getRequestTypeLabel(commentsModalItem.status)} Template
                        </p>
                      </div>
                    </div>
                    <p className="ml-9 mt-4 flex items-center gap-2 text-sm text-text-secondary">
                      <span>{getStatusDisplayLabel(commentsModalItem.status)}</span>
                      <span>•</span>
                      <span>Public</span>
                      <span>•</span>
                      <span>{formatApprovalDateTime(commentsModalItem.createdOn)}</span>
                    </p>
                  </div>
                )}

                {commentsModalItem.approverComments && (
                  <div>
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EA5AB7] text-xs font-semibold text-white">
                        A
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-medium text-text-primary">Admin</p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Reason:</span>{' '}
                          {commentsModalItem.approverComments}
                        </p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Request Type:</span>{' '}
                          {getRequestTypeLabel(commentsModalItem.status)} Template
                        </p>
                      </div>
                    </div>
                    <p className="ml-9 mt-4 flex items-center gap-2 text-sm text-text-secondary">
                      <span>{getStatusDisplayLabel(commentsModalItem.status)}</span>
                      <span>•</span>
                      <span>Public</span>
                      <span>•</span>
                      <span>{formatApprovalDateTime(commentsModalItem.createdOn)}</span>
                    </p>
                  </div>
                )}

                {!commentsModalItem.creatorComments && !commentsModalItem.approverComments && (
                  <div>
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EA5AB7] text-xs font-semibold text-white">
                        A
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-medium text-text-primary">Admin</p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Reason:</span> No comments were recorded for this action.
                        </p>
                        <p className="text-sm text-text-primary">
                          <span className="font-semibold">Request Type:</span>{' '}
                          {getRequestTypeLabel(commentsModalItem.status)} Template
                        </p>
                      </div>
                    </div>
                    <p className="ml-9 mt-4 flex items-center gap-2 text-sm text-text-secondary">
                      <span>{getStatusDisplayLabel(commentsModalItem.status)}</span>
                      <span>•</span>
                      <span>Public</span>
                      <span>•</span>
                      <span>{formatApprovalDateTime(commentsModalItem.createdOn)}</span>
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

        {actionModalItem && actionModalType && createPortal(
          <div className="fixed inset-0 z-modal-backdrop flex items-center justify-center bg-black/40 px-4">
            <div className="w-full max-w-[560px] rounded-xl border border-border-default bg-bg-white shadow-dropdown">
              <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
                <h3 className="text-base font-semibold text-text-primary">
                  {actionModalType === 'disable' && 'Disable Template'}
                  {actionModalType === 'approve_removal' && 'Template Removal'}
                  {actionModalType === 'reject_removal' && 'Reject Removal'}
                  {actionModalType === 're_enable' && 'Re-enable Template'}
                </h3>
                <button
                  type="button"
                  onClick={closeActionModal}
                  disabled={isSubmittingAction}
                  className="text-sm text-text-secondary transition hover:text-text-primary disabled:opacity-40"
                >
                  <LuX size={18} />
                </button>
              </div>

              <div className="space-y-4 px-5 py-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">Name</label>
                  <input
                    value={actionModalItem.templateName}
                    readOnly
                    className="h-10 w-full rounded-md border border-border-default bg-bg-muted px-3 text-sm text-text-primary"
                  />
                </div>

                {actionModalType === 'reject_removal' && (
                  <div>
                    <label className="mb-2 block text-xs font-medium text-text-secondary">Reasons</label>
                    <div className="space-y-2">
                      {STATUS_REASON_OPTIONS[actionModalType].map((reason) => (
                        <label key={reason} className="flex items-center gap-2 text-sm text-text-primary">
                          <input
                            type="checkbox"
                            checked={actionReasons.includes(reason)}
                            onChange={() => toggleActionReason(reason)}
                            className="h-4 w-4 rounded border-border-default"
                          />
                          {reason}
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-text-secondary">
                    {actionModalType === 're_enable'
                      ? 'Reason/Comments (Optional)'
                      : actionModalType === 'disable'
                        ? 'Reason'
                      : actionModalType === 'approve_removal'
                        ? 'Reason (Optional)'
                      : `Comment ${(actionModalType === 'reject_removal') ? '(Required)' : '(Optional)'}`}
                  </label>
                  <textarea
                    value={actionComment}
                    onChange={(event) => setActionComment(event.target.value)}
                    placeholder={
                      actionModalType === 're_enable'
                        ? 'Enter reason or comments'
                        : actionModalType === 'disable'
                          ? 'Enter reason for disabling template'
                        : actionModalType === 'approve_removal'
                          ? 'Enter reason (optional)'
                          : 'Enter comments'
                    }
                    rows={4}
                    className="w-full rounded-md border border-border-default bg-bg-white px-3 py-2 text-sm text-text-primary outline-none transition focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-border-default px-5 py-4">
                {actionModalType === 'reject_removal' && (
                  <button
                    type="button"
                    onClick={closeActionModal}
                    disabled={isSubmittingAction}
                    className="rounded-md border border-border-default bg-bg-white px-4 py-2 text-sm font-medium text-text-secondary transition hover:bg-bg-muted disabled:opacity-40"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={submitStatusAction}
                  disabled={isSubmittingAction || !canManageTaskTemplates}
                  className="rounded-md bg-reinvent-gradient px-4 py-2 text-sm font-medium text-text-inverse transition hover:opacity-90 disabled:opacity-40"
                >
                  {isSubmittingAction
                    ? 'Processing...'
                    : actionModalType === 're_enable'
                      ? 'Proceed to Enable'
                      : actionModalType === 'approve_removal'
                        ? 'Proceed to Approval'
                      : 'Confirm'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 py-2 text-body-md text-text-secondary">
          <p>Showing {activeResultsCount} of {activeTotalItems} results</p>
          {activeResultsCount < activeTotalItems && (
            <p className="text-xs text-text-secondary">Scroll down to load more</p>
          )}
        </div>

        <div ref={loadMoreRef} className="h-2 w-full" aria-hidden="true" />
      </>
      )}
      </div>

      {/* Toast Notification */}
      {toastMessage?.visible && (
        <Toast title={toastMessage.title} variant="success" position="bottom-left" onClose={() => setToastMessage(null)} />
      )}

      {/* Shared Template Removal Dialog for pending_removal actions */}
      <TemplateRemovalDialog
        isOpen={removalDialogOpen}
        templateName={removalDialogItem?.templateName}
        mode={removalDialogMode}
        isSubmitting={isSubmittingRemovalDialog}
        reasonRequired={removalDialogMode === 'reject'}
        onCancel={() => setRemovalDialogOpen(false)}
        onConfirm={handleRemovalDialogConfirm}
      />

      {/* Portal-based approval actions menu (escapes overflow clipping) */}
      {openApprovalMenuId &&
        approvalMenuItem &&
        approvalMenuPos &&
        createPortal(
          <div
            ref={approvalMenuRef}
            style={{
              position: 'fixed',
              top: approvalMenuPos.top,
              left: approvalMenuPos.left,
            }}
            className="z-[1300] w-44 rounded-md border border-border-default bg-bg-white py-1 shadow-dropdown"
          >
            {isPendingApprovalStatus(approvalMenuItem.status) && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateLibrary(approvalMenuItem)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openApproveModal(approvalMenuItem)}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openRejectModal(approvalMenuItem)}
                >
                  Reject
                </button>
              </>
            )}

            {isPublishedStatus(approvalMenuItem.status) && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateLibrary(approvalMenuItem)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openActionModal(approvalMenuItem, 'disable')}
                >
                  Disable
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateComments(approvalMenuItem)}
                >
                  View comments
                </button>
              </>
            )}

            {isPendingRemovalStatus(approvalMenuItem.status) && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateLibrary(approvalMenuItem)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openActionModal(approvalMenuItem, 'approve_removal')}
                >
                  Approve removal
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openRejectModal(approvalMenuItem)}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateComments(approvalMenuItem)}
                >
                  View comments
                </button>
              </>
            )}

            {isRejectedStatus(approvalMenuItem.status) && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateLibrary(approvalMenuItem)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary opacity-50"
                  disabled
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary opacity-50"
                  disabled
                >
                  Rejected
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateComments(approvalMenuItem)}
                >
                  View comments
                </button>
              </>
            )}

            {isDisabledStatus(approvalMenuItem.status) && (
              <>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateLibrary(approvalMenuItem)}
                >
                  View
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  disabled={!canManageTaskTemplates}
                  onClick={() => openActionModal(approvalMenuItem, 're_enable')}
                >
                  Enable
                </button>
                <button
                  type="button"
                  className="flex w-full items-center px-3 py-2 text-left text-xs text-text-secondary transition hover:bg-bg-muted hover:text-text-primary"
                  onClick={() => openTemplateComments(approvalMenuItem)}
                >
                  View comments
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </section>
  );
}
