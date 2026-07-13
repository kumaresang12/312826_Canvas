import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type FC,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowRight } from 'react-icons/lu';
import { formatDateLabel } from '../../utils/formatDates';
import {
  useGetAuditLog,
  type AuditLogEvent,
  type AuditLogGroupedResponse,
  type AuditLogResponse,
} from '../../api/session-api';
import { useCanvasSessionStore } from '../../stores/canvasSessionStore';
import noActivityLogIcon from '../../icons/No_activity_log.svg';
import ProjectActivityLogHeader, {
  FILTER_OPTIONS,
  getSectionLabel,
  type ActivityLogExportFormat,
  type ActivityLogFilterCategory,
  type ActivityLogSortDirection,
} from './ProjectActivityLogHeader';
import ProjectActivityLogDateRangeDialog, {
  type ActivityLogDateRange,
} from './ProjectActivityLogDateRangeDialog';

interface ProjectActivityLogProps {
  projectId?: string | null;
  projectName?: string | null;
  isEmpty?: boolean;
  showTitle?: boolean;
  isReadOnly?: boolean;
  refreshTrigger?: number;
}

type ProjectActivityLogErrorBoundaryProps = {
  children: ReactNode;
};

type ProjectActivityLogErrorBoundaryState = {
  hasError: boolean;
};

interface ActivityLogStatusMessageProps {
  message: string;
}

interface ActivityLogEmptyStateProps {
  message: string;
}

interface ActivityLogEntry {
  id: string;
  message: string;
  timestamp: string;
  username: string | null;
  category: ActivityLogFilterCategory;
  eventType: string;
  resourceType: string;
}

interface ActivityLogGroup {
  category: ActivityLogFilterCategory;
  entries: ActivityLogEntry[];
}

class ProjectActivityLogErrorBoundary extends Component<
  ProjectActivityLogErrorBoundaryProps,
  ProjectActivityLogErrorBoundaryState
> {
  state: ProjectActivityLogErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ProjectActivityLogErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[ProjectActivityLog] Render error:', error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
          Unable to load activity log.
        </div>
      );
    }

    return this.props.children;
  }
}

const ActivityLogStatusMessage: FC<ActivityLogStatusMessageProps> = ({ message }) => (
  <div className="flex items-center justify-center py-8 text-sm text-text-secondary">{message}</div>
);

const ActivityLogEmptyState: FC<ActivityLogEmptyStateProps> = ({ message }) => (
  <div className="flex min-h-[420px] w-full items-center justify-center rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-6 py-10">
    <div className="flex max-w-[320px] flex-col items-center text-center">
      <div className="flex h-10 w-10 items-center justify-center">
        <img
          src={noActivityLogIcon}
          alt="No activity log"
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <p className="mt-4 font-['Graphik'] text-[15px] font-medium leading-6 text-[color:var(--color-text-primary)]">
        {message}
      </p>
    </div>
  </div>
);

const ALL_FILTER_CATEGORIES: ActivityLogFilterCategory[] = [
  'General',
  'Context',
  'Team Members',
  'Chat Sessions',
  'Policies',
];

const sanitizeProjectFilters = (filters: string[] | undefined): ActivityLogFilterCategory[] => {
  if (!Array.isArray(filters)) {
    return [];
  }

  return filters.filter((filter): filter is ActivityLogFilterCategory =>
    ALL_FILTER_CATEGORIES.includes(filter as ActivityLogFilterCategory)
  );
};

const sanitizeSelectedUsers = (
  candidateUsers: string[] | undefined,
  availableUsers: { username: string; active: boolean }[]
): string[] => {
  if (!Array.isArray(candidateUsers)) {
    return [];
  }

  const availableUsernames = new Set(availableUsers.map((user) => user.username));

  return candidateUsers.filter((username) => availableUsernames.has(username));
};

const CATEGORY_LABEL_BY_KEY: Record<string, ActivityLogFilterCategory> = {
  general: 'General',
  context: 'Context',
  policies: 'Policies',
  'team-members': 'Team Members',
  'chat-sessions': 'Chat Sessions',
  team_members: 'Team Members',
  teammembers: 'Team Members',
};

const normalizeValue = (value: string): string => value.trim().toLowerCase();

const formatFallbackEventMessage = (value: string): string => value.replace(/_/g, ' ');

const getActivityFilterCategory = (activity: AuditLogEvent): ActivityLogFilterCategory => {
  const combinedText = [
    activity.resource_type,
    activity.event_type,
    activity.username,
    typeof activity.event_data?.message === 'string' ? activity.event_data.message : '',
  ]
    .join(' ')
    .toLowerCase();

  if (
    combinedText.includes('team') ||
    combinedText.includes('member') ||
    combinedText.includes('assignee') ||
    combinedText.includes('owner')
  ) {
    return 'Team Members';
  }

  if (
    combinedText.includes('policy') ||
    combinedText.includes('model') ||
    combinedText.includes('classification') ||
    combinedText.includes('region')
  ) {
    return 'Policies';
  }

  if (
    combinedText.includes('journey') ||
    combinedText.includes('step') ||
    combinedText.includes('context') ||
    combinedText.includes('attachment')
  ) {
    return 'Context';
  }

  return 'General';
};

const getCategoryFromKey = (value: string): ActivityLogFilterCategory => {
  const normalizedValue = normalizeValue(value);

  if (CATEGORY_LABEL_BY_KEY[normalizedValue]) {
    return CATEGORY_LABEL_BY_KEY[normalizedValue];
  }

  if (normalizedValue.includes('team') || normalizedValue.includes('member')) {
    return 'Team Members';
  }

  if (normalizedValue.includes('policy') || normalizedValue.includes('model')) {
    return 'Policies';
  }

  if (normalizedValue.includes('context') || normalizedValue.includes('journey')) {
    return 'Context';
  }

  return 'General';
};

const isAuditLogGroupedResponse = (value: AuditLogResponse): value is AuditLogGroupedResponse =>
  typeof value === 'object' && value !== null && 'audit_events' in value;

const getDisplayUsername = (username: string | null): string => {
  if (typeof username === 'string' && username.trim().length > 0) {
    return username.trim();
  }

  return 'Current Users';
};

const getEventMessage = (activity: AuditLogEvent): string => {
  const message = activity.event_data?.message;

  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }

  return formatFallbackEventMessage(activity.event_type);
};

const getDisplayMessage = (activity: ActivityLogEntry): string => {
  if (activity.message.trim().length > 0) {
    return activity.message;
  }

  return `${activity.category} updated`;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const HighlightedText: FC<{ text: string; query?: string }> = ({ text, query }) => {
  if (!query || query.trim() === '') return <>{text}</>;

  try {
    const pattern = escapeRegExp(query.trim());
    const regex = new RegExp(pattern, 'gi');
    const parts: Array<{ text: string; match: boolean }> = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;

    while ((m = regex.exec(text)) !== null) {
      if (m.index > lastIndex) {
        parts.push({ text: text.slice(lastIndex, m.index), match: false });
      }
      parts.push({ text: m[0], match: true });
      lastIndex = m.index + m[0].length;
    }

    if (lastIndex < text.length) {
      parts.push({ text: text.slice(lastIndex), match: false });
    }

    return (
      <>
        {parts.map((p, i) =>
          p.match ? (
            <mark key={i} className="rounded-sm bg-yellow-100 px-0.5 text-yellow-800">
              {p.text}
            </mark>
          ) : (
            <span key={i}>{p.text}</span>
          )
        )}
      </>
    );
  } catch {
    return <>{text}</>;
  }
};

const getCategoryBadgeClassName = (category: ActivityLogFilterCategory): string => {
  if (category === 'General') {
    return 'bg-[var(--color-notification-priority-high-bg)] text-[var(--color-notification-priority-high-text)]';
  }

  if (category === 'Context') {
    return 'bg-[var(--color-danger-light)] text-[var(--color-danger-text)]';
  }

  if (category === 'Policies') {
    return 'bg-[var(--color-warning-light)] text-[var(--color-warning-text)]';
  }

  return 'bg-[var(--color-info-light)] text-[var(--color-info-text)]';
};

// Normalizes the legacy flat audit event shape into the grouped activity log view model.
const createActivityEntryFromFlatEvent = (activity: AuditLogEvent): ActivityLogEntry => {
  const category = getActivityFilterCategory(activity);

  return {
    id: activity.id,
    message: getEventMessage(activity),
    timestamp: activity.occurred_at,
    username: activity.username,
    category,
    eventType: activity.event_type,
    resourceType: activity.resource_type,
  };
};

// Normalizes the new backend audit_events payload so the renderer can stay shape-agnostic.
const createActivityEntriesFromGroupedResponse = (result: AuditLogGroupedResponse): ActivityLogEntry[] =>
  Object.entries(result.audit_events).flatMap(([categoryKey, entries]) => {
    const category = getCategoryFromKey(categoryKey);
    const normalizedCategoryKey = normalizeValue(categoryKey);

    return entries.map((entry, index) => ({
      id: `${result.project_id}-${normalizedCategoryKey}-${entry.timestamp}-${index}`,
      message: typeof entry.message === 'string' ? entry.message : '',
      timestamp: entry.timestamp,
      username: entry.username ?? null,
      category,
      eventType: normalizedCategoryKey,
      resourceType: normalizedCategoryKey,
    }));
  });

const getEventsFromAuditResponse = (result: AuditLogResponse): ActivityLogEntry[] => {
  if (Array.isArray(result)) {
    return result.map(createActivityEntryFromFlatEvent);
  }

  if (isAuditLogGroupedResponse(result)) {
    return createActivityEntriesFromGroupedResponse(result);
  }

  return Array.isArray(result.events) ? result.events.map(createActivityEntryFromFlatEvent) : [];
};

const matchesActivitySearch = (activity: ActivityLogEntry, query: string): boolean => {
  const normalizedQuery = query.trim().toLowerCase();

  if (normalizedQuery.length === 0) {
    return true;
  }

  const searchableContent = [
    getDisplayMessage(activity),
    activity.category,
    getDisplayUsername(activity.username),
    formatDateLabel(activity.timestamp),
    activity.resourceType,
    activity.eventType,
  ]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .toLowerCase();

  return searchableContent.includes(normalizedQuery);
};

const parseDateRangeBoundary = (value: string, boundary: 'start' | 'end'): number => {
  const [year, month, day] = value.split('-').map(Number);
  const date =
    boundary === 'start'
      ? new Date(year, month - 1, day, 0, 0, 0, 0)
      : new Date(year, month - 1, day, 23, 59, 59, 999);

  return date.getTime();
};

const matchesActivityDateRange = (
  activity: ActivityLogEntry,
  dateRange: ActivityLogDateRange
): boolean => {
  if (!dateRange.startDate || !dateRange.endDate) {
    return true;
  }

  const activityTimestamp = Date.parse(activity.timestamp);

  if (Number.isNaN(activityTimestamp)) {
    return false;
  }

  const startTimestamp = parseDateRangeBoundary(dateRange.startDate, 'start');
  const endTimestamp = parseDateRangeBoundary(dateRange.endDate, 'end');

  return activityTimestamp >= startTimestamp && activityTimestamp <= endTimestamp;
};

const escapeCsvValue = (value: unknown): string => {
  const normalizedValue = typeof value === 'string' ? value : String(value ?? '');
  const escapedValue = normalizedValue.replace(/"/g, '""');

  return /[",\n]/.test(escapedValue) ? `"${escapedValue}"` : escapedValue;
};

const downloadBlob = (blob: Blob, fileName: string): void => {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.click();
  window.URL.revokeObjectURL(objectUrl);
};

const sanitizeFileNamePart = (value: string): string =>
  value
    .trim()
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

const padTimestampSegment = (value: number): string => value.toString().padStart(2, '0');

const formatExportTimestamp = (date: Date): string =>
  [
    date.getFullYear(),
    padTimestampSegment(date.getMonth() + 1),
    padTimestampSegment(date.getDate()),
  ].join('');

const getExportFileName = (
  projectName: string | null | undefined,
  format: ActivityLogExportFormat,
  createdAt: Date = new Date()
): string => {
  const normalizedProjectName =
    typeof projectName === 'string' && projectName.trim().length > 0
      ? sanitizeFileNamePart(projectName)
      : 'activity-log';

  return `${normalizedProjectName}_${formatExportTimestamp(createdAt)}.${format}`;
};

const formatActivityDateOnly = (value: string): string => {
  if (!value) return 'Unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Unavailable';

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

// Shared metadata keeps the parent and child rows visually consistent while allowing date-only headings.
const ChevronIcon: FC<{ isExpanded: boolean }> = ({ isExpanded }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`h-4 w-4 shrink-0 text-[color:var(--color-text-secondary)] transition-transform ${isExpanded ? 'rotate-90' : 'rotate-0'}`}
    aria-hidden="true"
  >
    <path d="m6 3 5 5-5 5" />
  </svg>
);

interface ActivityLogMetadataProps {
  timestamp: string;
  username: string | null;
  tone?: 'default' | 'muted';
  dateOnly?: boolean;
}

const ActivityLogMetadata: FC<ActivityLogMetadataProps> = ({
  timestamp,
  username,
  tone = 'default',
  dateOnly = false,
}) => (
  <p
    className={`font-['Graphik'] text-[12px] leading-4 ${
      tone === 'muted'
        ? 'text-[color:var(--color-text-tertiary)]'
        : 'text-[color:var(--color-text-secondary)]'
    }`}
  >
    {dateOnly ? formatActivityDateOnly(timestamp) : formatDateLabel(timestamp)}
    <span
      className={`mx-2 inline-block h-1 w-1 rounded-full align-middle ${
        tone === 'muted'
          ? 'bg-[var(--color-border-default-alt)]'
          : 'bg-[var(--color-border-default)]'
      }`}
    />
    {getDisplayUsername(username)}
  </p>
);

interface ActivityLogTreeConnectorProps {
  isLast: boolean;
}

// The child connector is isolated so the tree path can be tuned without touching card layout logic.
const ActivityLogTreeConnector: FC<ActivityLogTreeConnectorProps> = ({ isLast }) => (
  <div className="absolute left-0 top-[-18px] bottom-0 w-11" aria-hidden="true">
    <div
      className={`absolute left-3 w-px bg-[var(--color-border-special)] ${isLast ? 'top-0 h-[46px]' : 'top-0 bottom-0'}`}
    />
    <div className="absolute left-3 top-[46px] h-[18px] w-[22px] rounded-bl-[16px] border-b border-l border-[var(--color-border-special)]" />
    <span className="absolute left-[27px] top-[56px] text-[color:var(--color-text-secondary)]">
      <LuArrowRight className="h-3.5 w-3.5" />
    </span>
  </div>
);

interface ActivityLogTreeItemProps {
  entry: ActivityLogEntry;
  categoryLabel: string;
  isExpanded: boolean;
  onToggle: () => void;
  isUserActive?: boolean;
  searchQuery?: string;
  inactiveLabel: string;
}

const ActivityLogTreeItem: FC<ActivityLogTreeItemProps> = ({
  entry,
  categoryLabel,
  isExpanded,
  onToggle,
  isUserActive = true,
  searchQuery,
  inactiveLabel,
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-expanded={isExpanded}
    aria-label={`${categoryLabel} activity log group`}
    className="flex w-full items-start gap-3 px-4 py-4 text-left"
  >
    <span className="pt-1">
      <ChevronIcon isExpanded={isExpanded} />
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-start xl:justify-between xl:gap-4">
        <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-['Graphik'] text-[14px] leading-5 text-[color:var(--color-text-primary)]">
            <span className="min-w-0 break-words font-medium text-[color:var(--color-text-primary)]">
              <HighlightedText text={getDisplayMessage(entry)} query={searchQuery} />
            </span>
            <span
              className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] ${getCategoryBadgeClassName(entry.category)}`}
            >
              {categoryLabel}
            </span>
          </p>
        </div>
        <div className="shrink-0 pt-0.5 flex items-center gap-2">
          <ActivityLogMetadata timestamp={entry.timestamp} username={entry.username} />
          {!isUserActive && entry.username ? (
            <span className="ml-2 rounded-[6px] bg-[var(--color-bg-muted-alt)] px-2 py-0.5 text-[12px] text-[color:var(--color-text-tertiary)]">
              {inactiveLabel}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  </button>
);

interface ActivityLogTreeChildProps {
  entry: ActivityLogEntry;
  isLast: boolean;
  isUserActive?: boolean;
  searchQuery?: string;
  inactiveLabel: string;
}

const ActivityLogTreeChild: FC<ActivityLogTreeChildProps> = ({
  entry,
  isLast,
  isUserActive = true,
  searchQuery,
  inactiveLabel,
}) => (
  <div className="relative pl-10">
    <ActivityLogTreeConnector isLast={isLast} />
    <div className="rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-3">
      <div className="flex flex-col gap-2">
        <p className="min-w-0 break-words font-['Graphik'] text-[14px] leading-5 text-[color:var(--color-text-primary)]">
          <HighlightedText text={getDisplayMessage(entry)} query={searchQuery} />
        </p>
        <div className="flex items-center gap-2">
          <ActivityLogMetadata timestamp={entry.timestamp} username={entry.username} tone="muted" />
          {!isUserActive && entry.username ? (
            <span className="ml-2 rounded-[6px] bg-[var(--color-bg-muted-alt)] px-2 py-0.5 text-[12px] text-[color:var(--color-text-tertiary)]">
              {inactiveLabel}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  </div>
);

const ProjectActivityLogContent: FC<ProjectActivityLogProps> = ({
  projectId,
  projectName,
  isEmpty = false,
  showTitle = true,
  isReadOnly = false,
  refreshTrigger = 0,
}) => {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const { t: tProject } = useTranslation('project');
  const inactiveLabel = tProject('detail?.activityLog?.filter?.inactive');
  const getAuditLog = useGetAuditLog();
  const [users, setUsers] = useState<{ username: string; active: boolean }[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [activities, setActivities] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortDirection, setSortDirection] = useState<ActivityLogSortDirection>('desc');
  const [selectedFilters, setSelectedFilters] = useState<ActivityLogFilterCategory[]>(
    ALL_FILTER_CATEGORIES
  );
  const [expandedCategories, setExpandedCategories] = useState<ActivityLogFilterCategory[]>(
    ALL_FILTER_CATEGORIES
  );
  const [dateRange, setDateRange] = useState<ActivityLogDateRange>({
    startDate: null,
    endDate: null,
  });
  const [isDateDialogOpen, setIsDateDialogOpen] = useState(false);
  const dateDialogAnchorRef = useRef<HTMLDivElement | null>(null);
  const hasInitializedUserSelectionRef = useRef(false);

  const activityLogState = useCanvasSessionStore((s) => s.activityLogState);
  const setActivityLogState = useCanvasSessionStore((s) => s.setActivityLogState);
  

  const handleDateClick = (): void => {
    if (isReadOnly) return;
    setIsDateDialogOpen((currentValue) => !currentValue);
  };

  useEffect(() => {
    if (!projectId || isEmpty) {
      setActivities([]);
      setLoading(false);
      setError(null);
      // Debug: missing projectId or empty state
      console.debug('[ProjectActivityLog] loadAuditLog skipped, projectId or isEmpty:', {
        projectId,
        isEmpty,
      });
      return;
    }

    let cancelled = false;

    const loadAuditLog = async () => {
      setLoading(true);
      setError(null);
      try {
        // Debug: calling getAuditLog
        console.debug('[ProjectActivityLog] calling getAuditLog', { projectId });

        const result = await getAuditLog(projectId);

        // Debug: got result
        console.debug('[ProjectActivityLog] getAuditLog result', { projectId, result });

        if (!cancelled) {
          setActivities(getEventsFromAuditResponse(result));
          // If backend returns users alongside grouped audit_events, populate users list
          if (isAuditLogGroupedResponse(result)) {
            const maybeUsers = (result as unknown as { users?: unknown }).users;
            if (Array.isArray(maybeUsers)) {
              const apiUsers = maybeUsers as Array<{ username: string; active?: boolean }>;
              setUsers(apiUsers.map((u) => ({ username: u.username, active: !!u.active })));
            }
          }
        }
      } catch (fetchError) {
        // Debug: fetch failed
        console.error('[ProjectActivityLog] getAuditLog failed', fetchError);

        if (!cancelled) {
          const message =
            fetchError instanceof Error ? fetchError.message : 'Failed to load activity log';
          setError(message);
          setActivities([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadAuditLog();

    return () => {
      cancelled = true;
    };
  }, [getAuditLog, isEmpty, projectId, refreshTrigger]);

  // When users are loaded and no users are selected yet, select all users by default
  useEffect(() => {
    if (users.length === 0) return;

    const validStoredUsers = sanitizeSelectedUsers(activityLogState?.selectedUsers, users);

    if (!hasInitializedUserSelectionRef.current) {
      if (validStoredUsers.length > 0) {
        setSelectedUsers(validStoredUsers);
      } else if (selectedUsers.length === 0) {
        setSelectedUsers(users.map((u) => u.username));
      }

      hasInitializedUserSelectionRef.current = true;
      return;
    }

    setSelectedUsers((currentUsers) => {
      const sanitizedUsers = sanitizeSelectedUsers(currentUsers, users);

      return sanitizedUsers.length === currentUsers.length ? currentUsers : sanitizedUsers;
    });
  }, [users, selectedUsers.length, activityLogState?.selectedUsers]);

  // Hydrate local UI state from session store on mount (store is authoritative)
  useEffect(() => {
    if (!activityLogState) return;

    if (typeof activityLogState.searchQuery === 'string') setSearchQuery(activityLogState.searchQuery);

    if (Array.isArray(activityLogState.selectedFilters)) {
      setSelectedFilters(sanitizeProjectFilters(activityLogState.selectedFilters));
    }

    if (Array.isArray(activityLogState.selectedUsers)) {
      setSelectedUsers(activityLogState.selectedUsers);
    }

    if (activityLogState.dateRange) setDateRange(activityLogState.dateRange as ActivityLogDateRange);

    if (activityLogState.sortDirection) setSortDirection(activityLogState.sortDirection);

    if (Array.isArray(activityLogState.expandedCategories) && activityLogState.expandedCategories.length > 0) {
      try {
        setExpandedCategories(activityLogState.expandedCategories as ActivityLogFilterCategory[]);
      } catch (err) {
        void err;
      }
    }
  }, []); // run once on mount

  const sortedActivities = useMemo(
    () =>
      [...activities].sort((left, right) => {
        const leftTime = Date.parse(left.timestamp);
        const rightTime = Date.parse(right.timestamp);

        return sortDirection === 'desc' ? rightTime - leftTime : leftTime - rightTime;
      }),
    [activities, sortDirection]
  );

  const visibleActivities = useMemo(
    () =>
      sortedActivities.filter(
        (activity) =>
          matchesActivitySearch(activity, searchQuery) &&
          matchesActivityDateRange(activity, dateRange) &&
          (selectedFilters.length === 0 || selectedFilters.includes(activity.category)) &&
          (selectedUsers.length === 0 || (typeof activity.username === 'string' && selectedUsers.includes(activity.username)))
      ),
    [dateRange, searchQuery, selectedFilters, sortedActivities, selectedUsers]
  );

  const visibleGroups = useMemo<ActivityLogGroup[]>(() => {
    const groups = new Map<ActivityLogFilterCategory, ActivityLogEntry[]>();

    visibleActivities.forEach((activity) => {
      const existingEntries = groups.get(activity.category);

      if (existingEntries) {
        existingEntries.push(activity);
        return;
      }

      groups.set(activity.category, [activity]);
    });

    return ALL_FILTER_CATEGORIES.filter((category) => groups.has(category)).map((category) => ({
      category,
      entries: groups.get(category) ?? [],
    }));
  }, [visibleActivities]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedFilters.length !== ALL_FILTER_CATEGORIES.length ||
    (dateRange.startDate !== null && dateRange.endDate !== null);

  const toggleCategory = (category: ActivityLogFilterCategory): void => {
    setExpandedCategories((currentCategories) => {
      const next = currentCategories.includes(category)
        ? currentCategories.filter((currentCategory) => currentCategory !== category)
        : [...currentCategories, category];
      try {
        setActivityLogState({ expandedCategories: next });
      } catch (err) {
        void err;
      }
      return next;
    });
  };

  const handleExport = async (format: ActivityLogExportFormat): Promise<void> => {
    if (typeof window === 'undefined' || visibleActivities.length === 0) {
      return;
    }

    const exportFileName = getExportFileName(projectName, format);

    if (format === 'csv') {
      const header = ['Message', 'Category', 'Date', 'User', 'Event Type', 'Resource Type'];
      const rows = visibleActivities.map((activity) => [
        getDisplayMessage(activity),
        activity.category,
        formatDateLabel(activity.timestamp),
        getDisplayUsername(activity.username),
        activity.eventType,
        activity.resourceType,
      ]);
      const csvContent = [header, ...rows]
        .map((row) => row.map((value) => escapeCsvValue(value)).join(','))
        .join('\n');

      downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }), exportFileName);
      return;
    }

    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);

    const pdfDocument = new jsPDF({
      orientation: 'landscape',
      unit: 'pt',
      format: 'a4',
    });

    pdfDocument.setFont('helvetica', 'bold');
    pdfDocument.setFontSize(16);
    pdfDocument.text('Activity Log', 40, 40);

    pdfDocument.setFont('helvetica', 'normal');
    pdfDocument.setFontSize(10);
    pdfDocument.text(`Generated ${new Date().toLocaleString()}`, 40, 58);

    autoTable(pdfDocument, {
      startY: 74,
      margin: { top: 74, right: 40, bottom: 40, left: 40 },
      head: [['Message', 'Category', 'Date', 'User', 'Event Type', 'Resource Type']],
      body: visibleActivities.map((activity) => [
        getDisplayMessage(activity),
        activity.category,
        formatDateLabel(activity.timestamp),
        getDisplayUsername(activity.username),
        activity.eventType,
        activity.resourceType,
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 9,
        cellPadding: 8,
        lineColor: [223, 231, 232],
        lineWidth: 1,
        textColor: [27, 32, 60],
        valign: 'middle',
      },
      headStyles: {
        fillColor: [247, 248, 248],
        textColor: [27, 32, 60],
        fontStyle: 'bold',
      },
      bodyStyles: {
        fillColor: [255, 255, 255],
      },
      alternateRowStyles: {
        fillColor: [252, 252, 252],
      },
      columnStyles: {
        0: { cellWidth: 260 },
        1: { cellWidth: 80 },
        2: { cellWidth: 110 },
        3: { cellWidth: 90 },
        4: { cellWidth: 110 },
        5: { cellWidth: 100 },
      },
      didDrawPage: () => {
        const pageHeight = pdfDocument.internal.pageSize.getHeight();
        const pageWidth = pdfDocument.internal.pageSize.getWidth();
        const pageNumber = pdfDocument.getNumberOfPages();

        pdfDocument.setFontSize(9);
        pdfDocument.setTextColor(102, 112, 133);
        pdfDocument.text(`Page ${pageNumber}`, pageWidth - 70, pageHeight - 20, {
          align: 'right',
        });
      },
    });

    pdfDocument.save(exportFileName);
  };

  const content = (() => {
    if (loading) {
      return <ActivityLogStatusMessage message={t('loading?.activityLog')} />;
    }

    if (error) {
      return <ActivityLogStatusMessage message={error} />;
    }

    if (isEmpty || sortedActivities.length === 0) {
      return <ActivityLogEmptyState message={tEmpty('activityLog?.notFound')} />;
    }

    if (visibleActivities.length === 0) {
      return (
        <ActivityLogEmptyState
          message={hasActiveFilters ? tEmpty('activityLog?.notFound') : tEmpty('activityLog?.emptyYet')}
        />
      );
    }

    return (
      <div className="flex w-full flex-col gap-4">
        {visibleGroups.map((group) => {
          const [latestEntry, ...childEntries] = group.entries;
          const isExpanded = expandedCategories.includes(group.category);
          const latestUserActive =
            typeof latestEntry.username === 'string'
              ? users.find((u) => u.username === latestEntry.username)?.active ?? true
              : true;

          return (
            <div
              key={group.category}
              className="overflow-hidden rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)]"
            >
              <ActivityLogTreeItem
                entry={latestEntry}
                categoryLabel={getSectionLabel(group.category, tProject)}
                isExpanded={isExpanded}
                onToggle={() => toggleCategory(group.category)}
                searchQuery={searchQuery}
                isUserActive={latestUserActive}
                inactiveLabel={inactiveLabel}
              />
              {isExpanded && childEntries.length > 0 ? (
                <div className="px-4 pb-4">
                  <div className="flex flex-col gap-3">
                    {childEntries.map((entry, index) => {
                      const childUserActive =
                        typeof entry.username === 'string'
                          ? users.find((u) => u.username === entry.username)?.active ?? true
                          : true;

                      return (
                        <ActivityLogTreeChild
                          key={entry.id}
                          entry={entry}
                          isLast={index === childEntries.length - 1}
                          isUserActive={childUserActive}
                          searchQuery={searchQuery}
                          inactiveLabel={inactiveLabel}
                        />
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  })();

  return (
    <div className="flex w-full flex-col gap-4">
      <div ref={dateDialogAnchorRef} className="relative">
        <ProjectActivityLogHeader
          showTitle={showTitle}
          searchValue={searchQuery}
          sortDirection={sortDirection}
          selectedFilters={selectedFilters}
          sectionOptions={FILTER_OPTIONS}
          users={users}
          selectedUsers={selectedUsers}
          isReadOnly={isReadOnly}
          hasDateFilter={dateRange.startDate !== null && dateRange.endDate !== null}
          onSearchChange={(v) => {
            setSearchQuery(v);
            try {
              setActivityLogState({ searchQuery: v });
            } catch (err) {
              void err;
            }
          }}
          onFilterApply={(filters, usersSel) => {
            setSelectedFilters(filters);
            setSelectedUsers(usersSel ?? []);
            try {
              setActivityLogState({ selectedFilters: filters, selectedUsers: usersSel ?? [] });
            } catch (err) {
              void err;
            }
          }}
          onDateClick={handleDateClick}
          onSortChange={(d) => {
            setSortDirection(d);
            try {
              setActivityLogState({ sortDirection: d });
            } catch (err) {
              void err;
            }
          }}
          onExport={handleExport}
          disableExport={visibleActivities.length === 0}
        />
        <ProjectActivityLogDateRangeDialog
          isOpen={isDateDialogOpen && !isReadOnly}
          value={dateRange}
          anchorRef={dateDialogAnchorRef}
          onApply={(r) => {
            setDateRange(r);
            try {
              setActivityLogState({ dateRange: r });
            } catch (err) {
              void err;
            }
          }}
          onClose={() => setIsDateDialogOpen(false)}
        />
      </div>

      {content}
    </div>
  );
};

const ProjectActivityLog: FC<ProjectActivityLogProps> = (props) => (
  <ProjectActivityLogErrorBoundary>
    <ProjectActivityLogContent {...props} />
  </ProjectActivityLogErrorBoundary>
);

export default ProjectActivityLog;
