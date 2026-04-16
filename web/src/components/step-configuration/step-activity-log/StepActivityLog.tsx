import { Component, type ErrorInfo, type FC, type ReactNode } from 'react';
import { LuArrowRight } from 'react-icons/lu';

import noActivityLogIcon from '../../../icons/No_activity_log.svg';
import { formatDateLabel } from '../../../utils/formatDates';
import ProjectActivityLogDateRangeDialog from '../../project-configuration/ProjectActivityLogDateRangeDialog';
import ProjectActivityLogHeader, {
  type ActivityLogFilterCategory,
} from '../../project-configuration/ProjectActivityLogHeader';
import { useStepActivityLogFilters } from './useStepActivityLogFilters';
import { useStepActivityLogSetup } from './useStepActivityLogSetup';
import {
  formatActivityDateOnly,
  getCategoryBadgeClassName,
  getDisplayMessage,
  getDisplayUsername,
  type StepActivityLogEntry,
} from './stepActivityLogShared';

type StepActivityLogErrorBoundaryProps = {
  children: ReactNode;
};

type StepActivityLogErrorBoundaryState = {
  hasError: boolean;
};

interface ActivityLogEmptyStateProps {
  message: string;
}

class StepActivityLogErrorBoundary extends Component<
  StepActivityLogErrorBoundaryProps,
  StepActivityLogErrorBoundaryState
> {
  state: StepActivityLogErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): StepActivityLogErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[StepActivityLog] Render error:', error, errorInfo);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
          Unable to load step activity log.
        </div>
      );
    }

    return this.props.children;
  }
}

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
      <p className="mt-4 font-['Graphik'] text-[15px] font-medium leading-6 text-[#11153B]">
        {message}
      </p>
    </div>
  </div>
);

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const HighlightedText: FC<{ text: string; query?: string }> = ({ text, query }) => {
  if (!query || query.trim() === '') return <>{text}</>;

  try {
    const pattern = escapeRegExp(query.trim());
    const regex = new RegExp(pattern, 'gi');
    const parts: Array<{ text: string; match: boolean }> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ text: text.slice(lastIndex, match.index), match: false });
      }

      parts.push({ text: match[0], match: true });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push({ text: text.slice(lastIndex), match: false });
    }

    return (
      <>
        {parts.map((part, index) =>
          part.match ? (
            <mark key={index} className="rounded-sm bg-yellow-100 px-0.5 text-yellow-800">
              {part.text}
            </mark>
          ) : (
            <span key={index}>{part.text}</span>
          )
        )}
      </>
    );
  } catch {
    return <>{text}</>;
  }
};

const ChevronIcon: FC<{ isExpanded: boolean }> = ({ isExpanded }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`h-4 w-4 shrink-0 text-[#667085] transition-transform ${isExpanded ? 'rotate-90' : 'rotate-0'}`}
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
      tone === 'muted' ? 'text-[#A4ACB9]' : 'text-[color:var(--color-text-secondary)]'
    }`}
  >
    {dateOnly ? formatActivityDateOnly(timestamp) : formatDateLabel(timestamp)}
    <span
      className={`mx-2 inline-block h-1 w-1 rounded-full align-middle ${
        tone === 'muted' ? 'bg-[#D7DCEA]' : 'bg-[#CBD5E1]'
      }`}
    />
    {getDisplayUsername(username)}
  </p>
);

interface ActivityLogTreeConnectorProps {
  isLast: boolean;
}

const ActivityLogTreeConnector: FC<ActivityLogTreeConnectorProps> = ({ isLast }) => (
  <div className="absolute left-0 top-[-18px] bottom-0 w-11" aria-hidden="true">
    <div
      className={`absolute left-3 w-px bg-[#6E8891] ${isLast ? 'top-0 h-[46px]' : 'top-0 bottom-0'}`}
    />
    <div className="absolute left-3 top-[46px] h-[18px] w-[22px] rounded-bl-[16px] border-b border-l border-[#6E8891]" />
    <span className="absolute left-[27px] top-[56px] text-[#6E8891]">
      <LuArrowRight className="h-3.5 w-3.5" />
    </span>
  </div>
);

interface ActivityLogTreeItemProps {
  entry: StepActivityLogEntry;
  category: ActivityLogFilterCategory;
  isExpanded: boolean;
  onToggle: () => void;
  isUserActive?: boolean;
  searchQuery?: string;
}

const ActivityLogTreeItem: FC<ActivityLogTreeItemProps> = ({
  entry,
  category,
  isExpanded,
  onToggle,
  isUserActive = true,
  searchQuery,
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-expanded={isExpanded}
    aria-label={`${category} activity log group`}
    className="flex w-full items-start gap-3 px-4 py-4 text-left"
  >
    <span className="pt-1">
      <ChevronIcon isExpanded={isExpanded} />
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-col gap-2 xl:flex-row xl:items-start xl:justify-between xl:gap-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-['Graphik'] text-[14px] leading-5 text-[color:var(--color-text-primary)]">
            <span className="min-w-0 break-words font-medium text-[#11153B]">
              <HighlightedText text={getDisplayMessage(entry)} query={searchQuery} />
            </span>
            <span
              className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] ${getCategoryBadgeClassName(category)}`}
            >
              {category}
            </span>
          </p>
        </div>
        <div className="shrink-0 pt-0.5 flex items-center gap-2">
          <ActivityLogMetadata timestamp={entry.timestamp} username={entry.username} dateOnly />
          {!isUserActive && entry.username ? (
            <span className="ml-2 rounded-[6px] bg-[#F3F4F6] px-2 py-0.5 text-[12px] text-[#6B7280]">
              Inactive
            </span>
          ) : null}
        </div>
      </div>
    </div>
  </button>
);

interface ActivityLogTreeChildProps {
  entry: StepActivityLogEntry;
  isLast: boolean;
  isUserActive?: boolean;
  searchQuery?: string;
}

const ActivityLogTreeChild: FC<ActivityLogTreeChildProps> = ({
  entry,
  isLast,
  isUserActive = true,
  searchQuery,
}) => (
  <div className="relative pl-10">
    <ActivityLogTreeConnector isLast={isLast} />
    <div className="rounded-[8px] border border-[var(--color-border-default)] bg-[#FCFCFD] px-4 py-3">
      <div className="flex flex-col gap-2">
        <p className="min-w-0 break-words font-['Graphik'] text-[14px] leading-5 text-[color:var(--color-text-primary)]">
          <HighlightedText text={getDisplayMessage(entry)} query={searchQuery} />
        </p>
        <div className="flex items-center gap-2">
          <ActivityLogMetadata timestamp={entry.timestamp} username={entry.username} tone="muted" />
          {!isUserActive && entry.username ? (
            <span className="ml-2 rounded-[6px] bg-[#F3F4F6] px-2 py-0.5 text-[12px] text-[#6B7280]">
              Inactive
            </span>
          ) : null}
        </div>
      </div>
    </div>
  </div>
);

const StepActivityLogContent: FC = () => {
  const {
    activities,
    users,
    activityTypeOptions,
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
    expandedCategories,
    dateRange,
    setDateRange,
    isDateDialogOpen,
    setIsDateDialogOpen,
    dateDialogAnchorRef,
    toggleCategory,
    handleDateClick,
  } = useStepActivityLogSetup();

  const { visibleActivities, visibleGroups, hasActiveFilters, userActiveByName, handleExport } =
    useStepActivityLogFilters({
      activities,
      users,
      selectedUsers,
      selectedActivityTypes,
      searchQuery,
      sortDirection,
      selectedFilters,
      dateRange,
    });

  const content = (() => {
    if (activities.length === 0) {
      return <ActivityLogEmptyState message="No step activity found!" />;
    }

    if (visibleActivities.length === 0) {
      return (
        <ActivityLogEmptyState
          message={hasActiveFilters ? 'No step activity found!' : 'No step activity yet.'}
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
              ? userActiveByName.get(latestEntry.username) ?? true
              : true;

          return (
            <div
              key={group.category}
              className="overflow-hidden rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)]"
            >
              <ActivityLogTreeItem
                entry={latestEntry}
                category={group.category}
                isExpanded={isExpanded}
                onToggle={() => toggleCategory(group.category)}
                searchQuery={searchQuery}
                isUserActive={latestUserActive}
              />
              {isExpanded && childEntries.length > 0 ? (
                <div className="px-4 pb-4">
                  <div className="flex flex-col gap-3">
                    {childEntries.map((entry, index) => {
                      const childUserActive =
                        typeof entry.username === 'string'
                          ? userActiveByName.get(entry.username) ?? true
                          : true;

                      return (
                        <ActivityLogTreeChild
                          key={entry.id}
                          entry={entry}
                          isLast={index === childEntries.length - 1}
                          isUserActive={childUserActive}
                          searchQuery={searchQuery}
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
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-['Graphik'] text-[16px] font-medium leading-5 text-[color:var(--color-text-primary)]">
            Step Activity Log
          </h3>
          <span className="rounded-full bg-[#F3F4F6] px-3 py-1 text-[12px] font-medium text-[#667085]">
            Mock Data
          </span>
        </div>

        <div className="mt-4">
          <ProjectActivityLogHeader
            showTitle={false}
            searchValue={searchQuery}
            sortDirection={sortDirection}
            selectedFilters={selectedFilters}
            users={users}
            selectedUsers={selectedUsers}
            activityTypeOptions={activityTypeOptions}
            selectedActivityTypes={selectedActivityTypes}
            hasDateFilter={dateRange.startDate !== null && dateRange.endDate !== null}
            onSearchChange={setSearchQuery}
            onFilterApply={(filters, usersSel, activityTypes) => {
              setSelectedFilters(filters);
              setSelectedUsers(usersSel ?? []);
              setSelectedActivityTypes(activityTypes ?? []);
            }}
            onDateClick={handleDateClick}
            onSortChange={setSortDirection}
            onExport={handleExport}
            disableExport={visibleActivities.length === 0}
          />
        </div>

        <ProjectActivityLogDateRangeDialog
          isOpen={isDateDialogOpen}
          value={dateRange}
          anchorRef={dateDialogAnchorRef}
          onApply={(range) => {
            setDateRange(range);
          }}
          onClose={() => setIsDateDialogOpen(false)}
        />
      </div>

      {content}
    </div>
  );
};

const StepActivityLog: FC = () => (
  <StepActivityLogErrorBoundary>
    <StepActivityLogContent />
  </StepActivityLogErrorBoundary>
);

export default StepActivityLog;