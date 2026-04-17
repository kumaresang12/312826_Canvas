import { useRef, useState } from 'react';

import type { ActivityLogDateRange } from '../../project-configuration/ProjectActivityLogDateRangeDialog';
import type {
  ActivityLogFilterCategory,
  ActivityLogSortDirection,
} from '../../project-configuration/ProjectActivityLogHeader';
import {
  STEP_FILTER_OPTIONS,
  MOCK_ACTIVITIES,
  MOCK_USERS,
  STEP_ACTIVITY_TYPE_OPTIONS,
} from './stepActivityLogShared';

export const useStepActivityLogSetup = () => {
  const [selectedUsers, setSelectedUsers] = useState<string[]>(() =>
    MOCK_USERS.map((user) => user.username)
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

  const handleDateClick = (): void => {
    setIsDateDialogOpen((currentValue) => !currentValue);
  };

  return {
    activities: MOCK_ACTIVITIES,
    users: MOCK_USERS,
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