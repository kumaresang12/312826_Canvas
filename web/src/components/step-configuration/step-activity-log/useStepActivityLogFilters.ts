import { useCallback, useMemo } from 'react';

import { formatDateLabel } from '../../../utils/formatDates';
import type { ActivityLogDateRange } from '../../project-configuration/ProjectActivityLogDateRangeDialog';
import type {
  ActivityLogExportFormat,
  ActivityLogFilterCategory,
  ActivityLogSortDirection,
} from '../../project-configuration/ProjectActivityLogHeader';
import {
  ALL_FILTER_CATEGORIES,
  getDisplayMessage,
  getDisplayUsername,
  type StepActivityLogEntry,
  type StepActivityLogGroup,
  type StepActivityUser,
} from './stepActivityLogShared';

interface UseStepActivityLogFiltersParams {
  activities: StepActivityLogEntry[];
  users: StepActivityUser[];
  selectedUsers: string[];
  selectedActivityTypes: string[];
  searchQuery: string;
  sortDirection: ActivityLogSortDirection;
  selectedFilters: ActivityLogFilterCategory[];
  dateRange: ActivityLogDateRange;
}

const matchesActivitySearch = (activity: StepActivityLogEntry, query: string): boolean => {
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
  activity: StepActivityLogEntry,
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
  format: ActivityLogExportFormat,
  createdAt: Date = new Date()
): string => `${sanitizeFileNamePart('step-activity-log')}_${formatExportTimestamp(createdAt)}.${format}`;

export const useStepActivityLogFilters = ({
  activities,
  users,
  selectedUsers,
  selectedActivityTypes,
  searchQuery,
  sortDirection,
  selectedFilters,
  dateRange,
}: UseStepActivityLogFiltersParams) => {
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
          (selectedActivityTypes.length === 0 ||
            selectedActivityTypes.includes(activity.activityType)) &&
          (selectedUsers.length === 0 ||
            (typeof activity.username === 'string' && selectedUsers.includes(activity.username)))
      ),
    [dateRange, searchQuery, selectedActivityTypes, selectedFilters, selectedUsers, sortedActivities]
  );

  const visibleGroups = useMemo<StepActivityLogGroup[]>(() => {
    const groups = new Map<ActivityLogFilterCategory, StepActivityLogEntry[]>();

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
    selectedActivityTypes.length > 0 && selectedActivityTypes.length !== 2 ||
    selectedUsers.length !== users.length ||
    (dateRange.startDate !== null && dateRange.endDate !== null);

  const userActiveByName = useMemo(
    () => new Map(users.map((user) => [user.username, user.active] as const)),
    [users]
  );

  const handleExport = useCallback(
    async (format: ActivityLogExportFormat): Promise<void> => {
      if (typeof window === 'undefined' || visibleActivities.length === 0) {
        return;
      }

      const exportFileName = getExportFileName(format);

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
      pdfDocument.text('Step Activity Log', 40, 40);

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
          3: { cellWidth: 110 },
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
    },
    [visibleActivities]
  );

  return {
    sortedActivities,
    visibleActivities,
    visibleGroups,
    hasActiveFilters,
    userActiveByName,
    handleExport,
  };
};