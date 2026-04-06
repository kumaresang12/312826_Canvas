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
import { formatDateLabel } from '../../utils/formatDates';
import { useGetAuditLog, type AuditLogEvent, type AuditLogResponse } from '../../api/session-api';
import ProjectActivityLogHeader, {
  type ActivityLogExportFormat,
  type ActivityLogFilterCategory,
  type ActivityLogSortDirection,
} from './ProjectActivityLogHeader';
import ProjectActivityLogDateRangeDialog, {
  type ActivityLogDateRange,
} from './ProjectActivityLogDateRangeDialog';

interface ProjectActivityLogProps {
  projectId?: string | null;
  isEmpty?: boolean;
  showTitle?: boolean;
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
  <div className="flex min-h-[420px] w-full items-center justify-center rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-6 py-10">
    <div className="flex max-w-[320px] flex-col items-center text-center">
      <div className="flex h-10 w-10 items-center justify-center">
        <img
          src="/images/Icons/No_activity_log.svg"
          alt="No activity log"
          className="max-h-full max-w-full object-contain"
        />
      </div>
      <p className="mt-4 font-['Graphik'] text-[15px] font-medium leading-6 text-[#11153B]">
        {message}
      </p>
    </div>
  </div>
);



const getEventBadge = (resourceType: string): string => {
  const normalized = resourceType.trim().toLowerCase();

  if (normalized === 'project') {
    return 'Project';
  }

  if (normalized === 'journey') {
    return 'Journey';
  }

  if (normalized === 'chat_session' || normalized === 'chat') {
    return 'Chat';
  }

  if (normalized === 'journey_draft' || normalized === 'journey') {
    return 'Journey';
  }

  if (normalized === 'step') {
    return 'Step';
  }

  return resourceType || 'Activity';
};

const getEventMessage = (activity: AuditLogEvent): string => {
  const message = activity.event_data?.message;
  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }

  return activity.event_type.replace(/_/g, ' ');
};

const ALL_FILTER_CATEGORIES: ActivityLogFilterCategory[] = [
  'General',
  'Context',
  'Team Member',
  'Policies',
];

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
    return 'Team Member';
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

// Search functionality in Activity Log is based on a simple substring match across multiple fields of the activity.

const matchesActivitySearch = (activity: AuditLogEvent, query: string): boolean => {
  const normalizedQuery = query.trim().toLowerCase();

  if (normalizedQuery.length === 0) {
    return true;
  }

  const searchableContent = [
    getEventMessage(activity),
    getEventBadge(activity.resource_type),
    activity.username,
    formatDateLabel(activity.occurred_at),
    activity.resource_type,
    activity.event_type,
  ]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .toLowerCase();

  return searchableContent.includes(normalizedQuery);
};


const getEventsFromAuditResponse = (result: AuditLogResponse): AuditLogEvent[] => {
  if (Array.isArray(result)) {
    return result;
  }

  return Array.isArray(result.events) ? result.events : [];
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
  activity: AuditLogEvent,
  dateRange: ActivityLogDateRange
): boolean => {
  if (!dateRange.startDate || !dateRange.endDate) {
    return true;
  }

  const activityTimestamp = Date.parse(activity.occurred_at);

  if (Number.isNaN(activityTimestamp)) {
    return false;
  }

  const startTimestamp = parseDateRangeBoundary(dateRange.startDate, 'start');
  const endTimestamp = parseDateRangeBoundary(dateRange.endDate, 'end');

  return activityTimestamp >= startTimestamp && activityTimestamp <= endTimestamp;
};

// Download CSV functionality includes basic escaping for values that contain commas, quotes, or newlines. Values with such characters are enclosed in double quotes, and any existing double quotes within values are escaped by doubling them. The print-friendly format generates a simple HTML document with inline styles to ensure it looks good when printed, regardless of the user's theme settings. It also uses theme token values to maintain visual consistency with the application's design.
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

const PDF_FILE_NAME = 'activity-log.pdf';
const CSV_FILE_NAME = 'activity-log.csv';

const ProjectActivityLogContent: FC<ProjectActivityLogProps> = ({
  projectId,
  isEmpty = false,
  showTitle = true,
}) => {
  const getAuditLog = useGetAuditLog();
  const [activities, setActivities] = useState<AuditLogEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortDirection, setSortDirection] = useState<ActivityLogSortDirection>('desc');
  const [selectedFilters, setSelectedFilters] = useState<ActivityLogFilterCategory[]>(
    ALL_FILTER_CATEGORIES
  );
  const [dateRange, setDateRange] = useState<ActivityLogDateRange>({
    startDate: null,
    endDate: null,
  });
  const [isDateDialogOpen, setIsDateDialogOpen] = useState(false);
  const dateDialogAnchorRef = useRef<HTMLDivElement | null>(null);

  const handleDateClick = (): void => {
    setIsDateDialogOpen((currentValue) => !currentValue);
  };

  useEffect(() => {
    if (!projectId || isEmpty) {
      setActivities([]);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;

    const loadAuditLog = async () => {
      setLoading(true);
      setError(null);

      try {
        const result = await getAuditLog(projectId);
        if (!cancelled) {
          setActivities(getEventsFromAuditResponse(result));
        }
      } catch (fetchError) {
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
  }, [getAuditLog, isEmpty, projectId]);

  const sortedActivities = useMemo(
    () =>
      [...activities].sort((left, right) => {
        const leftTime = Date.parse(left.occurred_at);
        const rightTime = Date.parse(right.occurred_at);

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
          (selectedFilters.length === 0 ||
            selectedFilters.includes(getActivityFilterCategory(activity)))
      ),
    [dateRange, searchQuery, selectedFilters, sortedActivities]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    selectedFilters.length !== ALL_FILTER_CATEGORIES.length ||
    (dateRange.startDate !== null && dateRange.endDate !== null);

  const handleExport = async (format: ActivityLogExportFormat): Promise<void> => {
    if (typeof window === 'undefined' || visibleActivities.length === 0) {
      return;
    }

    if (format === 'csv') {
      const header = ['Message', 'Category', 'Date', 'User', 'Event Type', 'Resource Type'];
      const rows = visibleActivities.map((activity) => [
        getEventMessage(activity),
        getEventBadge(activity.resource_type),
        formatDateLabel(activity.occurred_at),
        activity.username ?? '',
        activity.event_type,
        activity.resource_type,
      ]);
      const csvContent = [header, ...rows]
        .map((row) => row.map((value) => escapeCsvValue(value)).join(','))
        .join('\n');

      downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }), CSV_FILE_NAME);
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
        getEventMessage(activity),
        getEventBadge(activity.resource_type),
        formatDateLabel(activity.occurred_at),
        activity.username ?? '',
        activity.event_type,
        activity.resource_type,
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
        pdfDocument.text(
          `Page ${pageNumber}`,
          pageWidth - 70,
          pageHeight - 20,
          { align: 'right' }
        );
      },
    });

    pdfDocument.save(PDF_FILE_NAME);
  };

  const content = (() => {
    if (loading) {
      return <ActivityLogStatusMessage message="Loading activity log..." />;
    }

    if (error) {
      return <ActivityLogStatusMessage message={error} />;
    }

    if (isEmpty || sortedActivities.length === 0) {
      return <ActivityLogEmptyState message="No Activity log found!" />;
    }

    if (visibleActivities.length === 0) {
      return (
        <ActivityLogEmptyState
          message={hasActiveFilters ? 'No Activity log found!' : 'No activity yet.'}
        />
      );
    }

    return (
      <div className="flex w-full flex-col gap-4">
        {visibleActivities.map((activity) => {

          return (
            <div
              key={activity.id}
              className="flex items-center gap-4 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-2"
            >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-[var(--color-primary)]">
              {activity.resource_type === 'project' ? (
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4 text-primary"
                >
                  <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
                </svg>
              ) : activity.resource_type === 'journey_draft' ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    fill="none"
                  >
                    <path
                      d="M6.38531 9.99654L6.14398 9.99654C4.45106 9.99654 3.6046 9.99654 3.28329 9.69249C3.00554 9.42967 2.88245 9.04249 2.95744 8.66753C3.04419 8.23375 3.73525 7.74495 5.11737 6.76736L7.37546 5.17017C8.75758 4.19257 9.44865 3.70377 9.5354 3.26999C9.61039 2.89503 9.4873 2.50785 9.20955 2.24503C8.88823 1.94098 8.04178 1.94098 6.34886 1.94098L5.82975 1.94098M8.32975 9.99654C8.32975 9.07607 9.07594 8.32987 9.99642 8.32987C10.9169 8.32987 11.6631 9.07607 11.6631 9.99654C11.6631 10.917 10.9169 11.6632 9.99642 11.6632C9.07594 11.6632 8.32975 10.917 8.32975 9.99654ZM0.551974 2.21876C0.551974 1.29829 1.29817 0.552094 2.21864 0.552094C3.13912 0.552094 3.88531 1.29829 3.88531 2.21876C3.88531 3.13924 3.13912 3.88543 2.21864 3.88543C1.29817 3.88543 0.551974 3.13924 0.551974 2.21876Z"
                      stroke="currentColor"
                      strokeWidth="1.10417"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : activity.resource_type === 'chat_session' ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="lucide lucide-message-square w-[18px] h-[18px] shrink-0"
                  >
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 text-primary"
                  >
                    <path d="M20 7h-9" />
                    <path d="M14 17H5" />
                    <circle cx="17" cy="17" r="3" />
                    <circle cx="7" cy="7" r="3" />
                  </svg>
                )}
            </span>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-regular text-[color:var(--color-text-primary)]">
                {getEventMessage(activity)}
                <span className="mx-2 rounded-md bg-[var(--color-bg-muted)] px-2 py-0.5 text-xs text-[color:var(--color-text-secondary)]">
                  {getEventBadge(activity.resource_type)}
                </span>
              </p>
            </div>
               <p className="shrink-0 text-xs text-[color:var(--color-text-secondary)]">
                {formatDateLabel(activity.occurred_at)} · {activity.username}
              </p>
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
          hasDateFilter={dateRange.startDate !== null && dateRange.endDate !== null}
          onSearchChange={setSearchQuery}
          onFilterApply={setSelectedFilters}
          onDateClick={handleDateClick}
          onSortChange={setSortDirection}
          onExport={handleExport}
          disableExport={visibleActivities.length === 0}
        />
        <ProjectActivityLogDateRangeDialog
          isOpen={isDateDialogOpen}
          value={dateRange}
          anchorRef={dateDialogAnchorRef}
          onApply={setDateRange}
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
