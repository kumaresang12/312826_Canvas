import { Component, type ErrorInfo, type FC, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowRight } from 'react-icons/lu';

import noActivityLogIcon from '../../../icons/No_activity_log.svg';
import { formatDateLabel } from '../../../utils/formatDates';
import ProjectActivityLogDateRangeDialog from '../../project-configuration/ProjectActivityLogDateRangeDialog';
import { useStepActivityLogFilters } from './useStepActivityLogFilters';
import { useStepActivityLogSetup } from './useStepActivityLogSetup';
import {
  formatActivityDateOnly,
  getCategoryBadgeClassName,
  getDisplayMessage,
  getDisplayUsername,
  STEP_FILTER_OPTIONS,
  type StepActivityLogEntry,
} from './stepActivityLogShared';
import ProjectActivityLogHeader from '@/components/project-configuration/ProjectActivityLogHeader';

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
      <p className="mt-4 font-['Graphik'] text-[15px] font-medium leading-6 text-[color:var(--color-text-primary)]">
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
      tone === 'muted' ? 'text-[color:var(--color-text-tertiary)]' : 'text-[color:var(--color-text-secondary)]'
    }`}
  >
    {dateOnly ? formatActivityDateOnly(timestamp) : formatDateLabel(timestamp)}
    <span
      className={`mx-2 inline-block h-1 w-1 rounded-full align-middle ${
        tone === 'muted' ? 'bg-[var(--color-border-default)]' : 'bg-[var(--color-border-default)]'
      }`}
    />
    {getDisplayUsername(username)}
  </p>
);

const ActivityLogTypeBadge: FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex items-center rounded-[6px] bg-[var(--color-bg-muted)] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] text-[color:var(--color-text-primary)]">
    {label}
  </span>
);

const ActivityLogNavigationIcon: FC = () => (
  <span
    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#D9A62E_0%,#4FB8BE_100%)] text-white shadow-[0_8px_20px_rgba(79,184,190,0.18)]"
    aria-hidden="true"
  >
    <LuArrowRight className="h-4 w-4 stroke-[2.75]" />
  </span>
);

interface ActivityLogTreeItemProps {
  entry: StepActivityLogEntry;
  isUserActive?: boolean;
  searchQuery?: string;
  isViewIcon?: boolean;
}

const ActivityLogTreeItem: FC<ActivityLogTreeItemProps> = ({
  entry,
  isUserActive = true,
  searchQuery,
  isViewIcon = false,
}) => (
  <div className="rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 py-4">
    <div className="flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-2">
          <p className="flex flex-wrap items-center gap-2 font-['Graphik'] text-[14px] leading-5 text-[color:var(--color-text-primary)]">
            <span className="min-w-0 break-words font-medium text-[color:var(--color-text-primary)]">
              <HighlightedText text={getDisplayMessage(entry)} query={searchQuery} />
            </span>
           
            {entry.category !== 'General' ? (
              <span
                className={`inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium tracking-[0.02em] ${getCategoryBadgeClassName(entry.category)}`}
              >
                {entry.category}
              </span>
            ) : null}
             <ActivityLogTypeBadge label={entry.activityType} />
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ActivityLogMetadata timestamp={entry.timestamp} username={entry.username} />
            {!isUserActive && entry.username ? (
              <span className="rounded-[6px] bg-[var(--color-bg-muted-alt)] px-2 py-0.5 text-[12px] text-[color:var(--color-text-secondary)]">
                Inactive
              </span>
            ) : null}
          </div>
        </div>
      </div>
     {isViewIcon && <div className="m-auto pt-0.5">
        <ActivityLogNavigationIcon />
      </div>}
    </div>
  </div>
);

const StepActivityLogContent: FC = () => {
  const { t } = useTranslation('status');
  const { t: tEmpty } = useTranslation('emptyState');
  const {
    activities,
    users,
    isLoading,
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
    dateRange,
    setDateRange,
    isDateDialogOpen,
    setIsDateDialogOpen,
    dateDialogAnchorRef,
    handleDateClick,
  } = useStepActivityLogSetup();

  const { visibleActivities, userActiveByName, handleExport } = useStepActivityLogFilters({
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
    if (isLoading) {
      return <ActivityLogEmptyState message={t('loading?.stepActivityLog')} />;
    }

    if (activities.length === 0) {
      return <ActivityLogEmptyState message={tEmpty('activityLog?.noActivity')} />;
    }

    if (visibleActivities.length === 0) {
      return <ActivityLogEmptyState message={tEmpty('activityLog?.noMatchingResults')} />;
    }

    return (
      <div className="flex w-full flex-col gap-3">
        {visibleActivities.map((entry) => {
          const isUserActive =
            typeof entry.username === 'string' ? userActiveByName.get(entry.username) ?? true : true;

          return (
            <ActivityLogTreeItem
              key={entry.id}
              entry={entry}
              searchQuery={searchQuery}
              isUserActive={isUserActive}
            />
          );
        })}
      </div>
    );
  })();

  return (
    <div className="flex w-full flex-col gap-4">
      <div ref={dateDialogAnchorRef} className="relative">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-body-sm font-semibold text-[color:var(--color-text-primary)]">
            History
          </h3>
        </div>

        <div className="mt-4">
          <ProjectActivityLogHeader
            showTitle={false}
            searchValue={searchQuery}
            sortDirection={sortDirection}
            selectedFilters={selectedFilters}
            sectionOptions={STEP_FILTER_OPTIONS}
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