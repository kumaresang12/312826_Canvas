import { useEffect, useMemo, useRef, useState } from 'react';

import {
  useGetStepAuditLog,
  type StepAuditLogResponse,
} from '../../../api/session-api';
import { useRightPanel } from '../../../stores';

import type { ActivityLogDateRange } from '../../project-configuration/ProjectActivityLogDateRangeDialog';
import type {
  ActivityLogFilterCategory,
  ActivityLogSortDirection,
} from '../../project-configuration/ProjectActivityLogHeader';
import {
  STEP_FILTER_OPTIONS,
  STEP_ACTIVITY_TYPE_OPTIONS,
} from './stepActivityLogShared';

const normalizeCategory = (section: string | null | undefined): ActivityLogFilterCategory => {
  const normalized = (section ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ');

  if (normalized.includes('team')) return 'Team Members';
  if (normalized.includes('agent')) return 'Agent';

  return 'Overview';
};

const normalizeActivityType = (eventType: string | null | undefined): 'Execution' | 'Configuration' =>
  (eventType ?? '').trim().toLowerCase() === 'execution' ? 'Execution' : 'Configuration';

const inferResourceType = (subType: string | null | undefined, section: string | null | undefined): string => {
  const normalizedSubType = (subType ?? '').trim();
  if (normalizedSubType.length > 0) {
    return normalizedSubType.split('.')[0] ?? normalizedSubType;
  }

  return (section ?? '').trim() || 'step';
};

const mapApiResponse = (response: StepAuditLogResponse) => ({
  users: response.users.map((user) => ({
    username: user.username,
    active: user.active,
  })),
  activities: response.events.map((event) => ({
    id: event.event_id,
    message: event.summary ?? '',
    timestamp: event.timestamp,
    username: event.actor?.username ?? null,
    category: normalizeCategory(event.section),
    activityType: normalizeActivityType(event.event_type),
    eventType: event.sub_type || event.event_type,
    resourceType: inferResourceType(event.sub_type, event.section),
  })),
});

export const useStepActivityLogSetup = () => {
  const getStepAuditLog = useGetStepAuditLog();
  const { activeStepId, contentProps } = useRightPanel();
  const resolvedStepId = useMemo(() => {
    const taskMeta = contentProps?.taskMeta;
    const taskMetaStepId =
      typeof taskMeta?.step_id === 'string'
        ? taskMeta.step_id
        : typeof taskMeta?.stepId === 'string'
          ? taskMeta.stepId
          : null;

    return activeStepId ?? taskMetaStepId ?? null;
  }, [activeStepId, contentProps?.taskMeta]);

  const [activities, setActivities] = useState<ReturnType<typeof mapApiResponse>['activities']>([]);
  const [users, setUsers] = useState<ReturnType<typeof mapApiResponse>['users']>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<string[]>(() =>
    []
  );
  const [selectedActivityTypes, setSelectedActivityTypes] = useState<string[]>(() =>
    STEP_ACTIVITY_TYPE_OPTIONS.map((activityType) => activityType.value)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortDirection, setSortDirection] = useState<ActivityLogSortDirection>('desc');
  const [selectedFilters, setSelectedFilters] = useState<ActivityLogFilterCategory[]>(
    STEP_FILTER_OPTIONS
  );
  const [dateRange, setDateRange] = useState<ActivityLogDateRange>({
    startDate: null,
    endDate: null,
  });
  const [isDateDialogOpen, setIsDateDialogOpen] = useState(false);
  const dateDialogAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let isCancelled = false;

    if (!resolvedStepId) {
      setActivities([]);
      setUsers([]);
      setSelectedUsers([]);
      setIsLoading(false);
      return () => {
        isCancelled = true;
      };
    }

    setIsLoading(true);
    getStepAuditLog(resolvedStepId)
      .then((response) => {
        if (isCancelled) return;
        const mapped = mapApiResponse(response);
        setActivities(mapped.activities);
        setUsers(mapped.users);
        setSelectedUsers(mapped.users.map((user) => user.username));
      })
      .catch((error) => {
        if (isCancelled) return;
        console.error('[StepActivityLog] failed to load step audit events', error);
        setActivities([]);
        setUsers([]);
        setSelectedUsers([]);
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [getStepAuditLog, resolvedStepId]);

  const handleDateClick = (): void => {
    setIsDateDialogOpen((currentValue) => !currentValue);
  };

  return {
    activities,
    users,
    isLoading,
    activityTypeOptions: STEP_ACTIVITY_TYPE_OPTIONS,
    selectedUsers,
    setSelectedUsers,
    selectedActivityTypes,
    setSelectedActivityTypes,
    searchQuery,
    setSearchQuery,
    sortDirection,
    setSortDirection,
    selectedFilters,
    setSelectedFilters,
    dateRange,
    setDateRange,
    isDateDialogOpen,
    setIsDateDialogOpen,
    dateDialogAnchorRef,
    handleDateClick,
  };
};