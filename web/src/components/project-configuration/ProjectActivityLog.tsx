import {
  Component,
  useEffect,
  useMemo,
  useState,
  type ErrorInfo,
  type FC,
  type ReactNode,
} from 'react';

import { useGetAuditLog, type AuditLogEvent, type AuditLogResponse } from '../../api/session-api';

interface ProjectActivityLogProps {
  projectId?: string | null;
  isEmpty?: boolean;
}

type ProjectActivityLogErrorBoundaryProps = {
  children: ReactNode;
};

type ProjectActivityLogErrorBoundaryState = {
  hasError: boolean;
};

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

const formatDateLabel = (value: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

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


const getEventsFromAuditResponse = (result: AuditLogResponse): AuditLogEvent[] => {
  if (Array.isArray(result)) {
    return result;
  }

  return Array.isArray(result.events) ? result.events : [];
};

const ProjectActivityLogContent: FC<ProjectActivityLogProps> = ({ projectId, isEmpty = false }) => {
  const getAuditLog = useGetAuditLog();
  const [activities, setActivities] = useState<AuditLogEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    () => [...activities].sort((left, right) => Date.parse(right.occurred_at) - Date.parse(left.occurred_at)),
    [activities]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
        Loading activity log...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
        {error}
      </div>
    );
  }

  if (isEmpty || sortedActivities.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
        No activity yet.
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      {sortedActivities.map((activity) => {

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
            ) : activity.resource_type === "journey_draft" ? (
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
              ): activity.resource_type === "chat_session" ? (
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
};

const ProjectActivityLog: FC<ProjectActivityLogProps> = (props) => (
  <ProjectActivityLogErrorBoundary>
    <ProjectActivityLogContent {...props} />
  </ProjectActivityLogErrorBoundary>
);

export default ProjectActivityLog;
