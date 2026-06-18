import { useEffect, useMemo, useRef, useState, type FC, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { getDateLocale } from '../../i18n/dateLocale';

export interface ActivityLogDateRange {
  startDate: string | null;
  endDate: string | null;
}

interface ProjectActivityLogDateRangeDialogProps {
  isOpen: boolean;
  value: ActivityLogDateRange;
  anchorRef?: RefObject<HTMLElement | null>;
  onApply: (range: ActivityLogDateRange) => void;
  onClose: () => void;
}

interface DateDialogPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const DIALOG_MARGIN = 16;
const DIALOG_OFFSET = 12;
const DIALOG_MAX_WIDTH = 640;
const DIALOG_MIN_HEIGHT = 320;
const DIALOG_APPROX_HEIGHT = 560;

const normalizeMonth = (value: Date): Date => new Date(value.getFullYear(), value.getMonth(), 1);

const addMonths = (value: Date, count: number): Date =>
  new Date(value.getFullYear(), value.getMonth() + count, 1);

const parseDateKey = (value: string): Date => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const toDateKey = (value: Date): string => {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const buildMonthCells = (month: Date): Array<Date | null> => {
  const firstDayOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: Array<Date | null> = [];

  for (let index = 0; index < firstDayOfMonth.getDay(); index += 1) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(month.getFullYear(), month.getMonth(), day));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
};

const rangeContainsDate = (range: ActivityLogDateRange, dateKey: string): boolean => {
  if (!range.startDate || !range.endDate) {
    return false;
  }

  return dateKey > range.startDate && dateKey < range.endDate;
};

const getNextRange = (range: ActivityLogDateRange, clickedDateKey: string): ActivityLogDateRange => {
  if (!range.startDate || (range.startDate && range.endDate)) {
    return { startDate: clickedDateKey, endDate: null };
  }

  if (clickedDateKey < range.startDate) {
    return { startDate: clickedDateKey, endDate: range.startDate };
  }

  return { startDate: range.startDate, endDate: clickedDateKey };
};

const ChevronLeftIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
    aria-hidden="true"
  >
    <path d="m15 18-6-6 6-6" />
  </svg>
);

const ChevronRightIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
    aria-hidden="true"
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

const CloseIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
    aria-hidden="true"
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

interface CalendarMonthProps {
  month: Date;
  range: ActivityLogDateRange;
  onSelectDate: (dateKey: string) => void;
  showPreviousButton?: boolean;
  showNextButton?: boolean;
  onPreviousMonth?: () => void;
  onNextMonth?: () => void;
  weekdayLabels: string[];
  monthFormatter: Intl.DateTimeFormat;
  ariaDateFormatter: Intl.DateTimeFormat;
  previousMonthAria: string;
  nextMonthAria: string;
}

const CalendarMonth: FC<CalendarMonthProps> = ({
  month,
  range,
  onSelectDate,
  showPreviousButton = false,
  showNextButton = false,
  onPreviousMonth,
  onNextMonth,
  weekdayLabels,
  monthFormatter,
  ariaDateFormatter,
  previousMonthAria,
  nextMonthAria,
}) => {
  const monthCells = useMemo(() => buildMonthCells(month), [month]);

  return (
    <div className="flex min-w-0 flex-1 flex-col px-4 py-5 first:border-b first:border-[var(--color-border-default)] sm:first:border-b-0 sm:first:border-r">
      <div className="mb-4 flex items-center justify-between gap-3 text-[color:var(--color-text-primary)]">
        <button
          type="button"
          onClick={onPreviousMonth}
          disabled={!showPreviousButton}
          aria-label={previousMonthAria}
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
            showPreviousButton ? 'hover:bg-[var(--color-bg-muted)]' : 'invisible'
          }`}
        >
          <ChevronLeftIcon />
        </button>
        <p className="font-['Graphik'] text-[15px] font-medium leading-5 text-[color:var(--color-text-primary)]">
          {monthFormatter.format(month)}
        </p>
        <button
          type="button"
          onClick={onNextMonth}
          disabled={!showNextButton}
          aria-label={nextMonthAria}
          className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
            showNextButton ? 'hover:bg-[var(--color-bg-muted)]' : 'invisible'
          }`}
        >
          <ChevronRightIcon />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-2 text-center">
        {weekdayLabels.map((label) => (
          <span
            key={label}
            className="font-['Graphik'] text-[11px] font-medium uppercase leading-4 tracking-[0.04em] text-[color:var(--color-text-secondary)]"
          >
            {label}
          </span>
        ))}

        {monthCells.map((date, index) => {
          if (!date) {
            return <span key={`empty-${month.toISOString()}-${index}`} className="h-8 w-8" />;
          }

          const dateKey = toDateKey(date);
          const isStart = range.startDate === dateKey;
          const isEnd = range.endDate === dateKey;
          const isBoundary = isStart || isEnd;
          const isInRange = rangeContainsDate(range, dateKey);

          return (
            <div
              key={dateKey}
              className={`flex h-8 items-center justify-center ${
                isInRange ? 'bg-[#E7E6F6]' : ''
              } ${isStart ? 'rounded-l-[12px]' : ''} ${isEnd ? 'rounded-r-[12px]' : ''}`}
            >
              <button
                type="button"
                onClick={() => onSelectDate(dateKey)}
                aria-label={ariaDateFormatter.format(date)}
                aria-pressed={isBoundary}
                className={`flex h-8 w-8 items-center justify-center rounded-[12px] font-['Graphik'] text-[14px] leading-5 transition-colors ${
                  isBoundary
                    ? 'bg-[#27214F] font-medium text-white'
                    : isInRange
                      ? 'bg-[#E7E6F6] text-[#27214F]'
                      : 'text-[#2A2E52] hover:bg-[var(--color-bg-muted)]'
                }`}
              >
                {date.getDate()}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const ProjectActivityLogDateRangeDialog: FC<ProjectActivityLogDateRangeDialogProps> = ({
  isOpen,
  value,
  anchorRef,
  onApply,
  onClose,
}) => {
  const { t, i18n } = useTranslation('dialogs');
  const [draftRange, setDraftRange] = useState<ActivityLogDateRange>(value);
  const [visibleMonth, setVisibleMonth] = useState<Date>(() => normalizeMonth(new Date()));
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<DateDialogPosition | null>(null);

  const dateLocale = getDateLocale(i18n.language);
  const monthFormatter = useMemo(
    () => new Intl.DateTimeFormat(dateLocale, { month: 'long', year: 'numeric' }),
    [dateLocale],
  );
  const rangeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(dateLocale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    [dateLocale],
  );
  const ariaDateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(dateLocale, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    [dateLocale],
  );
  const weekdayLabels = useMemo(
    () => t('dateRange?.weekdays', { returnObjects: true }) as string[],
    [t, i18n.language],
  );

  const formatRangeLabel = (range: ActivityLogDateRange): string => {
    if (!range.startDate || !range.endDate) {
      return t('dateRange?.selectStartEnd');
    }

    return `${rangeFormatter.format(parseDateKey(range.startDate))} - ${rangeFormatter.format(parseDateKey(range.endDate))}`;
  };

  useEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    const updatePosition = (): void => {
      const anchorElement = anchorRef?.current;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const width = Math.min(DIALOG_MAX_WIDTH, viewportWidth - DIALOG_MARGIN * 2);

      if (!anchorElement) {
        setPosition({
          top: DIALOG_MARGIN,
          left: Math.max(DIALOG_MARGIN, (viewportWidth - width) / 2),
          width,
          maxHeight: Math.max(DIALOG_MIN_HEIGHT, viewportHeight - DIALOG_MARGIN * 2),
        });
        return;
      }

      const anchorRect = anchorElement.getBoundingClientRect();
      const availableBelow = viewportHeight - anchorRect.bottom - DIALOG_OFFSET - DIALOG_MARGIN;
      const availableAbove = anchorRect.top - DIALOG_OFFSET - DIALOG_MARGIN;
      const placeAbove = availableBelow < DIALOG_MIN_HEIGHT && availableAbove > availableBelow;
      const maxHeight = Math.max(
        DIALOG_MIN_HEIGHT,
        placeAbove ? availableAbove : availableBelow
      );
      const top = placeAbove
        ? Math.max(
            DIALOG_MARGIN,
            anchorRect.top - DIALOG_OFFSET - Math.min(DIALOG_APPROX_HEIGHT, maxHeight)
          )
        : Math.max(DIALOG_MARGIN, anchorRect.bottom + DIALOG_OFFSET);
      const left = Math.min(
        Math.max(DIALOG_MARGIN, anchorRect.right - width),
        viewportWidth - width - DIALOG_MARGIN
      );

      setPosition({ top, left, width, maxHeight });
    };

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorRef, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    setDraftRange(value);
    setVisibleMonth(
      normalizeMonth(value.startDate ? parseDateKey(value.startDate) : new Date())
    );
  }, [isOpen, value]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined' || position === null) {
    return null;
  }

  const leftMonth = visibleMonth;
  const rightMonth = addMonths(visibleMonth, 1);
  const canApply = draftRange.startDate !== null && draftRange.endDate !== null;

  return createPortal(
    <div
      className="fixed inset-0 z-[80]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('dateRange?.ariaLabel')}
        className="absolute flex min-w-0 flex-col overflow-hidden rounded-[16px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-[0px_18px_48px_rgba(16,24,40,0.14),0px_6px_18px_rgba(16,24,40,0.08)] sm:min-w-[560px]"
        style={{
          top: position.top,
          left: position.left,
          width: position.width,
          maxHeight: position.maxHeight,
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-default)] px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-2">
            <h3 className="font-['Graphik'] text-[17px] font-medium leading-6 text-[#2A2E52]">
              {t('dateRange?.title')}
            </h3>
            <p className="font-['Graphik'] text-[14px] font-normal leading-5 text-[#667085]">
              {formatRangeLabel(draftRange)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('dateRange?.closeAria')}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#667085] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[#2A2E52]"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="overflow-y-auto">
          <div className="flex flex-col sm:flex-row">
          <CalendarMonth
            month={leftMonth}
            range={draftRange}
            onSelectDate={(dateKey) => setDraftRange((currentRange) => getNextRange(currentRange, dateKey))}
            showPreviousButton
            onPreviousMonth={() => setVisibleMonth((currentMonth) => addMonths(currentMonth, -1))}
            weekdayLabels={weekdayLabels}
            monthFormatter={monthFormatter}
            ariaDateFormatter={ariaDateFormatter}
            previousMonthAria={t('dateRange?.previousMonth')}
            nextMonthAria={t('dateRange?.nextMonth')}
          />
          <CalendarMonth
            month={rightMonth}
            range={draftRange}
            onSelectDate={(dateKey) => setDraftRange((currentRange) => getNextRange(currentRange, dateKey))}
            showNextButton
            onNextMonth={() => setVisibleMonth((currentMonth) => addMonths(currentMonth, 1))}
            weekdayLabels={weekdayLabels}
            monthFormatter={monthFormatter}
            ariaDateFormatter={ariaDateFormatter}
            previousMonthAria={t('dateRange?.previousMonth')}
            nextMonthAria={t('dateRange?.nextMonth')}
          />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border-default)] px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => {
              onApply({ startDate: null, endDate: null });
              onClose();
            }}
            className="inline-flex h-9 items-center justify-center rounded-[8px] px-3 font-['Graphik'] text-[14px] font-medium leading-5 text-[#667085] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[#2A2E52]"
          >
            {t('dateRange?.clear')}
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => {
              onApply(draftRange);
              onClose();
            }}
            className="inline-flex h-10 min-w-[164px] items-center justify-center rounded-[8px] bg-[#4CB7C5] px-5 font-['Graphik'] text-[14px] font-medium leading-5 text-white transition-colors hover:bg-[#41aab7] disabled:cursor-not-allowed disabled:bg-[#BFDDE2]"
          >
            {t('dateRange?.applyFilter')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProjectActivityLogDateRangeDialog;