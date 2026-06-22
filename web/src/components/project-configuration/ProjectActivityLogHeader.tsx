import { useEffect, useRef, useState, type FC, type ReactNode } from "react";
import { createPortal } from "react-dom";
import AppTooltip from "../AppTooltip";

export type ActivityLogSortDirection = "asc" | "desc";
export type ActivityLogExportFormat = "csv" | "pdf";
export type ActivityLogFilterCategory =
  | "General"
  | "Context"
  | "Team Members"
  | "Chat Sessions"
  | "Policies"
  | "Overview"
  | "Agent";

export interface ActivityLogAdditionalFilterOption {
  value: string;
  label: string;
}

export const FILTER_OPTIONS: ActivityLogFilterCategory[] = [
  "General",
  "Context",
  "Team Members",
  "Chat Sessions",
  "Policies",
];

interface ProjectActivityLogHeaderProps {
  showTitle?: boolean;
  searchValue: string;
  sortDirection: ActivityLogSortDirection;
  selectedFilters: ActivityLogFilterCategory[];
  sectionOptions?: ActivityLogFilterCategory[];
  users?: { username: string; active: boolean }[];
  selectedUsers?: string[];
  activityTypeOptions?: ActivityLogAdditionalFilterOption[];
  selectedActivityTypes?: string[];
  isReadOnly?: boolean;
  hasDateFilter?: boolean;
  onSearchChange: (value: string) => void;
  onSortChange: (direction: ActivityLogSortDirection) => void;
  onExport: (format: ActivityLogExportFormat) => void;
  // onFilterApply receives selected section filters and optional selected usernames
  onFilterApply: (
    filters: ActivityLogFilterCategory[],
    users?: string[],
    activityTypes?: string[],
  ) => void;
  onDateClick?: () => void;
  disableExport?: boolean;
}

interface ActionButtonProps {
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  isActive?: boolean;
  showIndicator?: boolean;
  className?: string;
  children: ReactNode;
}

const SearchIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const FilterIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <path d="M4 6h16" />
    <path d="M7 12h10" />
    <path d="M10 18h4" />
  </svg>
);

const CalendarIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4" />
    <path d="M8 3v4" />
    <path d="M3 11h18" />
  </svg>
);

const SortIcon: FC<{ direction: ActivityLogSortDirection }> = ({
  direction,
}) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <path d="M8 6v12" />
    <path d="m5 9 3-3 3 3" opacity={direction === "asc" ? 1 : 0.35} />
    <path d="M16 6v12" />
    <path d="m13 15 3 3 3-3" opacity={direction === "desc" ? 1 : 0.35} />
  </svg>
);

const DownloadIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-[18px] w-[18px]"
    aria-hidden="true"
  >
    <path d="M12 3v11" />
    <path d="m8 10 4 4 4-4" />
    <path d="M4 21h16" />
  </svg>
);

// TODO : Need to replace with icons from design system once they are available

const CheckIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    fill="none"
    className="h-3.5 w-3.5"
    aria-hidden="true"
  >
    <path
      d="M4 8.2 6.6 10.8 12 5.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const DashIcon: FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    fill="none"
    className="h-3.5 w-3.5"
    aria-hidden="true"
  >
    <path
      d="M3 8h10"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const areStringArraysEqual = (left: string[], right: string[]): boolean =>
  left.length === right.length &&
  left.every((value, index) => value === right[index]);

const throttle = (callback: () => void, delay: number) => {
  let lastCall = 0;
  return () => {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      callback();
    }
  };
};

const ActionButton: FC<ActionButtonProps> = ({
  label,
  onClick,
  disabled = false,
  isActive = false,
  showIndicator = false,
  className = "",
  children,
}) => (
  <AppTooltip content={label}>
    <div className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        aria-disabled={disabled}
        disabled={disabled}
        className={`inline-flex h-10 w-10 items-center justify-center rounded-[8px] border bg-[var(--color-bg-white)] text-[var(--color-icon-default)] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${
          isActive
            ? "border-[#1B203C] text-[#1B203C] shadow-[0px_1px_2px_rgba(16,24,40,0.04)]"
            : "border-[var(--color-border-default)]"
        } ${className}`}
      >
        {children}
      </button>
      {showIndicator ? (
        <span className="pointer-events-none absolute right-0 top-0 h-2.5 w-2.5 -translate-y-1 translate-x-1 rounded-full bg-[#46AFB8] ring-2 ring-white" />
      ) : null}
    </div>
  </AppTooltip>
);

const ProjectActivityLogHeader: FC<ProjectActivityLogHeaderProps> = ({
  showTitle = true,
  searchValue,
  sortDirection,
  selectedFilters,
  sectionOptions = FILTER_OPTIONS,
  users = [],
  selectedUsers = [],
  activityTypeOptions = [],
  selectedActivityTypes = [],
  isReadOnly = false,
  hasDateFilter = false,
  onSearchChange,
  onSortChange,
  onExport,
  onFilterApply,
  onDateClick,
  disableExport = false,
}) => {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [draftFilters, setDraftFilters] =
    useState<ActivityLogFilterCategory[]>(selectedFilters);
  const [draftSelectedUsers, setDraftSelectedUsers] = useState<string[]>(
    selectedUsers ?? [],
  );
  const [draftSelectedActivityTypes, setDraftSelectedActivityTypes] = useState<
    string[]
  >(selectedActivityTypes ?? []);
  const [isSectionExpanded, setIsSectionExpanded] = useState(true);
  const [isUsersExpanded, setIsUsersExpanded] = useState(false);
  const [isActivityTypeExpanded, setIsActivityTypeExpanded] = useState(false);
  const [filterSearchQuery, setFilterSearchQuery] = useState("");
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const [filterMenuPosition, setFilterMenuPosition] = useState<{
    top: number;
    left: number;
    maxHeight: number;
    placement: "above" | "below";
  } | null>(null);
  const filterPortalRef = useRef<HTMLDivElement | null>(null);

  const hasActivityTypeFilter = activityTypeOptions.length > 0;
  const availableSectionOptions = sectionOptions;

  useEffect(() => {
    if (isFilterMenuOpen) {
      return;
    }

    const nextSelectedUsers = selectedUsers ?? [];
    const nextSelectedActivityTypes = selectedActivityTypes ?? [];

    setDraftFilters((currentFilters) =>
      areStringArraysEqual(currentFilters, selectedFilters)
        ? currentFilters
        : selectedFilters,
    );
    setDraftSelectedUsers((currentUsers) =>
      areStringArraysEqual(currentUsers, nextSelectedUsers)
        ? currentUsers
        : nextSelectedUsers,
    );
    setDraftSelectedActivityTypes((currentActivityTypes) =>
      areStringArraysEqual(currentActivityTypes, nextSelectedActivityTypes)
        ? currentActivityTypes
        : nextSelectedActivityTypes,
    );
  }, [isFilterMenuOpen, selectedActivityTypes, selectedFilters, selectedUsers]);

  useEffect(() => {
    if (!isReadOnly) {
      return;
    }
    setIsExportMenuOpen(false);
    setIsSortMenuOpen(false);
    setIsFilterMenuOpen(false);
  }, [isReadOnly]);

  useEffect(() => {
    if (!isFilterMenuOpen) {
      setFilterSearchQuery("");
    }
  }, [isFilterMenuOpen]);
  // Calculate filter button position for portal rendering
  useEffect(() => {
    if (!isFilterMenuOpen || !filterButtonRef.current) {
      setFilterMenuPosition(null);
      return;
    }

    const calculatePosition = () => {
      if (!filterButtonRef.current) return;
      const rect = filterButtonRef.current.getBoundingClientRect();

      const MENU_WIDTH = 330;
      const MENU_MAX_HEIGHT = 360;
      const VIEWPORT_GUTTER = 12;
      const TRIGGER_GAP = 8;
      const MIN_VISIBLE_HEIGHT = 120;

      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      const availableBelow = viewportHeight - rect.bottom - VIEWPORT_GUTTER;
      const availableAbove = rect.top - VIEWPORT_GUTTER;
      const renderBelow =
        availableBelow >= MIN_VISIBLE_HEIGHT || availableBelow >= availableAbove;

      const maxHeight = Math.max(
        MIN_VISIBLE_HEIGHT,
        Math.min(
          MENU_MAX_HEIGHT,
          (renderBelow ? availableBelow : availableAbove) - TRIGGER_GAP,
        ),
      );

      // Anchor popup to the trigger's right edge for better alignment with design
      const rightAlignedLeft = rect.right - MENU_WIDTH;
      const left = Math.min(
        Math.max(VIEWPORT_GUTTER, rightAlignedLeft),
        viewportWidth - MENU_WIDTH - VIEWPORT_GUTTER,
      );

      const placement: "above" | "below" = renderBelow ? "below" : "above";
      const top = renderBelow
        ? rect.bottom + TRIGGER_GAP
        : Math.max(VIEWPORT_GUTTER, rect.top - TRIGGER_GAP - MENU_MAX_HEIGHT);

      setFilterMenuPosition({
        top,
        left,
        maxHeight,
        placement,
      });
    };

    calculatePosition();
    
    // Use throttled scroll handler to recalculate position while keeping popup aligned
    const throttledScroll = throttle(calculatePosition, 50);
    window.addEventListener("scroll", throttledScroll, true); // Use capture phase for better responsiveness
    window.addEventListener("resize", calculatePosition);

    return () => {
      window.removeEventListener("scroll", throttledScroll, true);
      window.removeEventListener("resize", calculatePosition);
    };
  }, [isFilterMenuOpen]);
  useEffect(() => {
    if (!isExportMenuOpen && !isSortMenuOpen && !isFilterMenuOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent): void => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setIsExportMenuOpen(false);
      }

      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(event.target as Node)
      ) {
        setIsSortMenuOpen(false);
      }

      if (
        (filterMenuRef.current &&
          !filterMenuRef.current.contains(event.target as Node)) &&
        (filterPortalRef.current &&
          !filterPortalRef.current.contains(event.target as Node))
      ) {
        // apply drafts when the user clicks outside to close the filter menu
        onFilterApply(
          draftFilters,
          draftSelectedUsers,
          draftSelectedActivityTypes,
        );
        setIsFilterMenuOpen(false);
        setDraftFilters(selectedFilters);
        setDraftSelectedUsers(selectedUsers ?? []);
        setDraftSelectedActivityTypes(selectedActivityTypes ?? []);
      }
    };

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setIsExportMenuOpen(false);
        setIsSortMenuOpen(false);
        // apply drafts on Escape as well to avoid losing selections
        onFilterApply(
          draftFilters,
          draftSelectedUsers,
          draftSelectedActivityTypes,
        );
        setIsFilterMenuOpen(false);
        setDraftFilters(selectedFilters);
        setDraftSelectedUsers(selectedUsers ?? []);
        setDraftSelectedActivityTypes(selectedActivityTypes ?? []);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [
    draftFilters,
    draftSelectedActivityTypes,
    draftSelectedUsers,
    isExportMenuOpen,
    isFilterMenuOpen,
    isSortMenuOpen,
    onFilterApply,
    selectedActivityTypes,
    selectedFilters,
    selectedUsers,
  ]);

  const sectionCount = isFilterMenuOpen
    ? draftFilters.length
    : selectedFilters.length;
  const usersCount = isFilterMenuOpen
    ? draftSelectedUsers.length
    : (selectedUsers ?? []).length;
  const activityTypeCount = isFilterMenuOpen
    ? draftSelectedActivityTypes.length
    : (selectedActivityTypes ?? []).length;

  const hasFilterApplied =
    (sectionOptions !== undefined && selectedFilters.length < sectionOptions.length) ||
    ((selectedUsers ?? []).length > 0 && (selectedUsers ?? []).length < (users ?? []).length) ||
    ((selectedActivityTypes ?? []).length > 0 &&
      (selectedActivityTypes ?? []).length < activityTypeOptions.length);
  const hasSortApplied = sortDirection !== "desc";

  const handleExportOptionClick = (format: ActivityLogExportFormat): void => {
    onExport(format);
    setIsExportMenuOpen(false);
  };

  const handleSortOptionClick = (direction: ActivityLogSortDirection): void => {
    onSortChange(direction);
    setIsSortMenuOpen(false);
  };

  const toggleDraftFilter = (category: ActivityLogFilterCategory): void => {
    setDraftFilters((currentFilters) =>
      currentFilters.includes(category)
        ? currentFilters.filter(
            (currentCategory) => currentCategory !== category,
          )
        : [...currentFilters, category],
    );
  };

  const toggleDraftUser = (username: string): void => {
    setDraftSelectedUsers((current) =>
      current.includes(username)
        ? current.filter((u) => u !== username)
        : [...current, username],
    );
  };

  const toggleDraftActivityType = (activityType: string): void => {
    setDraftSelectedActivityTypes((current) =>
      current.includes(activityType)
        ? current.filter((item) => item !== activityType)
        : [...current, activityType],
    );
  };

  const handleFilterButtonClick = (): void => {
    setDraftFilters(selectedFilters);
    setDraftSelectedUsers(selectedUsers ?? []);
    setDraftSelectedActivityTypes(selectedActivityTypes ?? []);
    setIsExportMenuOpen(false);
    setIsSortMenuOpen(false);
    setIsFilterMenuOpen((currentValue) => {
      const next = !currentValue;
      if (!next) {
        // menu is closing — apply drafts so selections persist
        onFilterApply(
          draftFilters,
          draftSelectedUsers,
          draftSelectedActivityTypes,
        );
      }
      return next;
    });
  };

  const handleClearAllFilters = (): void => {
    setDraftFilters([]);
    setDraftSelectedUsers([]);
    setDraftSelectedActivityTypes([]);
    onFilterApply([], [], []);
    setIsFilterMenuOpen(false);
  };

  const handleApplyFilters = (): void => {
    onFilterApply(draftFilters, draftSelectedUsers, draftSelectedActivityTypes);
    setIsFilterMenuOpen(false);
  };

  const handleSortMenuClick = (): void => {
    setIsExportMenuOpen(false);
    setIsFilterMenuOpen(false);
    setIsSortMenuOpen((currentValue) => !currentValue);
  };

  const handleDateClick = (): void => {
    setIsExportMenuOpen(false);
    setIsSortMenuOpen(false);
    setIsFilterMenuOpen(false);
    onDateClick?.();
  };

  const handleDownloadMenuClick = (): void => {
    setIsFilterMenuOpen(false);
    setIsSortMenuOpen(false);
    setIsExportMenuOpen((currentValue) => !currentValue);
  };

  // Filter options based on search query
  const filteredSectionOptions = availableSectionOptions.filter((category) =>
    category.toLowerCase().includes(filterSearchQuery.toLowerCase())
  );

  const filteredUsers = (users ?? []).filter((u) =>
    u.username.toLowerCase().includes(filterSearchQuery.toLowerCase())
  );

  const filteredActivityTypes = activityTypeOptions.filter((option) =>
    option.label.toLowerCase().includes(filterSearchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-4">
      {showTitle ? (
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-['Graphik'] text-[16px] font-medium leading-5 text-[color:var(--color-text-primary)]">
            Activity Log
          </h3>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <label className="flex h-10 flex-1 items-center gap-4 rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-4 text-[color:var(--color-text-tertiary)] transition-colors focus-within:border-[var(--color-border-default)] focus-within:text-[color:var(--color-icon-default)]">
          <span className="text-[color:var(--color-icon-default)]">
            <SearchIcon />
          </span>
          <input
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search logs"
            aria-label="Search logs"
            disabled={isReadOnly}
            className="h-full flex-1 bg-transparent font-['Graphik'] text-[14px] font-normal leading-5 text-[color:var(--color-text-primary)] outline-none placeholder:text-[color:var(--color-text-tertiary)]"
          />
        </label>

        <div className="flex items-center gap-2 self-end lg:self-auto">
          <div ref={filterMenuRef} className="relative">
            <AppTooltip content="Filter">
              <button
                ref={filterButtonRef}
                type="button"
                aria-label="Filter"
                onClick={handleFilterButtonClick}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-[8px] border bg-[var(--color-bg-white)] text-[var(--color-icon-default)] transition-colors hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-primary)] disabled:cursor-not-allowed disabled:opacity-50 ${
                  isFilterMenuOpen
                    ? "border-[#1B203C] text-[#1B203C] shadow-[0px_1px_2px_rgba(16,24,40,0.04)]"
                    : "border-[var(--color-border-default)]"
                }`}
              >
                <FilterIcon />
                {hasFilterApplied ? (
                  <span className="pointer-events-none absolute right-0 top-0 h-2.5 w-2.5 -translate-y-1 translate-x-1 rounded-full bg-[#46AFB8] ring-2 ring-white" />
                ) : null}
              </button>
            </AppTooltip>

            {isFilterMenuOpen && !isReadOnly && filterMenuPosition
              ? createPortal(
                  <div
                    ref={filterPortalRef}
                    className="fixed z-50 box-border flex flex-col rounded-[12px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-[12px] py-[12px] shadow-[0px_8px_24px_rgba(16,24,40,0.12),0px_2px_6px_rgba(16,24,40,0.06)] overflow-y-auto"
                    style={{
                      width: "330px",
                      maxHeight: `${filterMenuPosition.maxHeight}px`,
                      top: `${filterMenuPosition.top}px`,
                      left: `${filterMenuPosition.left}px`,
                      transform:
                        filterMenuPosition.placement === "above"
                          ? "translateY(-100%)"
                          : "none",
                    }}
                    role="dialog"
                    aria-label="Filter"
                  >
                <p className="mb-[10px] px-[8px] font-['Graphik'] text-[10px] font-medium uppercase leading-[14px] tracking-[0.04em] text-[color:var(--color-text-tertiary)]">
                  Select Filters
                </p>

                <div className="mb-[12px] px-[8px]">
                  <label className="flex h-9 items-center gap-3 rounded-[6px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] px-3 text-[color:var(--color-text-tertiary)] transition-colors focus-within:border-[var(--color-border-default)] focus-within:text-[color:var(--color-icon-default)]">
                    <span className="text-[color:var(--color-icon-default)]">
                      <SearchIcon />
                    </span>
                    <input
                      type="search"
                      value={filterSearchQuery}
                      onChange={(event) => setFilterSearchQuery(event.target.value)}
                      placeholder="Search filters"
                      aria-label="Search filters"
                      className="h-full flex-1 bg-transparent font-['Graphik'] text-[13px] font-normal leading-4 text-[color:var(--color-text-primary)] outline-none placeholder:text-[color:var(--color-text-tertiary)]"
                    />
                  </label>
                </div>

                <div className="flex flex-1 flex-col gap-[8px] px-[8px]">
                  {/* Section group */}
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setIsSectionExpanded((v) => {
                          const next = !v;
                          if (next) setIsUsersExpanded(false);
                          if (next) setIsActivityTypeExpanded(false);
                          return next;
                        })
                      }
                      className="flex w-full items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-[10px]">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                            filteredSectionOptions.length > 0 && draftFilters.length === availableSectionOptions.length
                              ? "border-[#1B203C] bg-[#1B203C] text-white"
                              : draftFilters.length > 0
                              ? "border-[#1B203C] bg-[#1B203C] text-white"
                              : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            // toggle all section filters
                            if (
                              draftFilters.length ===
                              availableSectionOptions.length
                            ) {
                              setDraftFilters([]);
                            } else {
                              setDraftFilters([...availableSectionOptions]);
                            }
                          }}
                        >
                          {filteredSectionOptions.length > 0 && draftFilters.length === availableSectionOptions.length ? (
                            <CheckIcon />
                          ) : draftFilters.length > 0 ? (
                            <DashIcon />
                          ) : null}
                        </span>
                        <span className="font-['Graphik'] text-[14px] font-medium leading-5 text-[color:var(--color-text-primary)]">
                          Section ({sectionCount})
                        </span>
                      </div>
                      <div className="text-[12px] text-[color:var(--color-text-secondary)]">
                        {isSectionExpanded ? "▾" : "▸"}
                      </div>
                    </button>

                    {isSectionExpanded ? (
                      <div className="mt-2 flex flex-col gap-[8px] pl-7">
                        {filteredSectionOptions.map((category) => {
                          const isSelected = draftFilters.includes(category);

                          return (
                            <button
                              key={category}
                              type="button"
                              onClick={() => toggleDraftFilter(category)}
                              className="flex min-h-[22px] items-center gap-[10px] text-left"
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                  isSelected
                                    ? "border-[#1B203C] bg-[var(--color-bg-white)] text-[#1B203C]"
                                    : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                                }`}
                              >
                                {isSelected ? <CheckIcon /> : null}
                              </span>
                              <span className="font-['Graphik'] text-[14px] font-normal leading-5 text-[color:var(--color-text-primary)]">
                                {category}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  {/* Users group */}
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setIsUsersExpanded((v) => {
                          const next = !v;
                          if (next) setIsSectionExpanded(false);
                          if (next) setIsActivityTypeExpanded(false);
                          return next;
                        })
                      }
                      className="flex w-full items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-[10px]">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                            (users ?? []).length > 0 && draftSelectedUsers.length === (users ?? []).length
                              ? "border-[#1B203C] bg-[#1B203C] text-white"
                              : draftSelectedUsers.length > 0
                              ? "border-[#1B203C] bg-[#1B203C] text-white"
                              : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                          }`}
                          onClick={(e) => {
                            e.stopPropagation();
                            // toggle all users
                            const allUsernames = (users ?? []).map(
                              (u) => u.username,
                            );
                            if (
                              draftSelectedUsers.length === allUsernames.length
                            ) {
                              setDraftSelectedUsers([]);
                            } else {
                              setDraftSelectedUsers([...allUsernames]);
                            }
                          }}
                        >
                          {(users ?? []).length > 0 && draftSelectedUsers.length === (users ?? []).length ? (
                            <CheckIcon />
                          ) : draftSelectedUsers.length > 0 ? (
                            <DashIcon />
                          ) : null}
                        </span>
                        <span className="font-['Graphik'] text-[14px] font-medium leading-5 text-[color:var(--color-text-primary)]">
                          Users ({usersCount})
                        </span>
                      </div>
                      <div className="text-[12px] text-[color:var(--color-text-secondary)]">
                        {isUsersExpanded ? "▾" : "▸"}
                      </div>
                    </button>

                    {isUsersExpanded ? (
                      <div className="mt-2 flex max-h-[160px] flex-col gap-[8px] overflow-auto pl-7 pr-2">
                        {filteredUsers.map((u) => {
                          const isSelected = draftSelectedUsers.includes(
                            u.username,
                          );
                          return (
                            <button
                              key={u.username}
                              type="button"
                              onClick={() => toggleDraftUser(u.username)}
                              className="flex min-h-[28px] items-center gap-[10px] text-left w-full"
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                  isSelected
                                    ? "border-[#1B203C] bg-[var(--color-bg-white)] text-[#1B203C]"
                                    : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                                }`}
                              >
                                {isSelected ? <CheckIcon /> : null}
                              </span>
                              <div className="flex min-w-0 items-center gap-2">
                                <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[var(--color-bg-muted)] text-[12px] font-medium text-[color:var(--color-text-primary)]">
                                  {String(u.username).trim().charAt(0) ?? ""}
                                </div>
                                <span className="font-['Graphik'] text-[14px] font-normal leading-5 text-[color:var(--color-text-primary)] truncate max-w-[150px]">
                                  {u.username}
                                </span>
                                {!u.active ? (
                                  <span className="ml-2 rounded-[6px] bg-[var(--color-bg-muted-alt)] px-2 py-0.5 text-[12px] text-[color:var(--color-text-secondary)]">
                                    Inactive
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>

                  {hasActivityTypeFilter ? (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setIsActivityTypeExpanded((v) => {
                            const next = !v;
                            if (next) setIsSectionExpanded(false);
                            if (next) setIsUsersExpanded(false);
                            return next;
                          })
                        }
                        className="flex w-full items-center justify-between text-left"
                      >
                        <div className="flex items-center gap-[10px]">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                activityTypeOptions.length > 0 && draftSelectedActivityTypes.length === activityTypeOptions.length
                                ? "border-[#1B203C] bg-[#1B203C] text-white"
                                : draftSelectedActivityTypes.length > 0
                                ? "border-[#1B203C] bg-[#1B203C] text-white"
                                : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              const allActivityTypes = activityTypeOptions.map(
                                (item) => item.value,
                              );
                              if (
                                draftSelectedActivityTypes.length ===
                                allActivityTypes.length
                              ) {
                                setDraftSelectedActivityTypes([]);
                              } else {
                                setDraftSelectedActivityTypes([
                                  ...allActivityTypes,
                                ]);
                              }
                            }}
                          >
                            {activityTypeOptions.length > 0 && draftSelectedActivityTypes.length === activityTypeOptions.length ? (
                              <CheckIcon />
                            ) : draftSelectedActivityTypes.length > 0 ? (
                              <DashIcon />
                            ) : null}
                          </span>
                          <span className="font-['Graphik'] text-[14px] font-medium leading-5 text-[color:var(--color-text-primary)]">
                            Activity Type ({activityTypeCount})
                          </span>
                        </div>
                        <div className="text-[12px] text-[color:var(--color-text-secondary)]">
                          {isActivityTypeExpanded ? "▾" : "▸"}
                        </div>
                      </button>

                      {isActivityTypeExpanded ? (
                        <div className="mt-2 flex flex-col gap-[8px] pl-7">
                          {filteredActivityTypes.map((activityType) => {
                            const isSelected =
                              draftSelectedActivityTypes.includes(
                                activityType.value,
                              );

                            return (
                              <button
                                key={activityType.value}
                                type="button"
                                onClick={() =>
                                  toggleDraftActivityType(activityType.value)
                                }
                                className="flex min-h-[22px] items-center gap-[10px] text-left"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                                    isSelected
                                      ? "border-[#1B203C] bg-[var(--color-bg-white)] text-[#1B203C]"
                                      : "border-[#D7DCEA] bg-[var(--color-bg-white)] text-transparent"
                                  }`}
                                >
                                  {isSelected ? <CheckIcon /> : null}
                                </span>
                                <span className="font-['Graphik'] text-[14px] font-normal leading-5 text-[color:var(--color-text-primary)]">
                                  {activityType.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="mt-[14px] flex items-center justify-between gap-3 px-[2px]">
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="inline-flex h-8 w-[80px] items-center justify-center gap-[6px] rounded-md border border-[var(--color-border-default)] px-2 py-[6px] font-['Graphik'] text-[14px] font-medium leading-5 text-[color:var(--color-text-primary)] transition-colors hover:bg-bg-muted"
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyFilters}
                    className="inline-flex h-8 w-[69px] items-center justify-center gap-[6px] rounded-md bg-primary px-2 py-[6px] font-['Graphik'] text-[14px] font-medium leading-5 text-white transition-opacity hover:opacity-90"
                  >
                    Apply
                  </button>
                </div>
              </div>,
                  document.body
                )
              : null}
          </div>
          <ActionButton
            label="Date"
            onClick={handleDateClick}
            isActive={hasDateFilter}
            showIndicator={hasDateFilter}
            disabled={isReadOnly}
          >
            <CalendarIcon />
          </ActionButton>
          <div ref={sortMenuRef} className="relative">
            <ActionButton
              label="Sort"
              onClick={handleSortMenuClick}
              showIndicator={hasSortApplied}
              disabled={isReadOnly}
            >
              <SortIcon direction={sortDirection} />
            </ActionButton>

            {isSortMenuOpen && !isReadOnly ? (
              <div
                className="absolute right-0 top-full z-50 mt-1 flex shrink-0 flex-col gap-[3px] rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-dropdown"
                style={{ width: "105px", height: "73px" }}
                role="menu"
                aria-label="Sort activity log"
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={sortDirection === "desc"}
                  onClick={() => handleSortOptionClick("desc")}
                  className="flex shrink-0 items-center rounded-[6px] bg-transparent px-3 text-left font-['Graphik'] text-[14px] font-normal leading-[18px] text-[color:var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-muted)]"
                  style={{ height: "35px" }}
                >
                  Newest
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={sortDirection === "asc"}
                  onClick={() => handleSortOptionClick("asc")}
                  className="flex shrink-0 items-center rounded-[6px] bg-transparent px-3 text-left font-['Graphik'] text-[14px] font-normal leading-[18px] text-[color:var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-muted)]"
                  style={{ height: "35px" }}
                >
                  Oldest
                </button>
              </div>
            ) : null}
          </div>
          <div ref={exportMenuRef} className="relative">
            <ActionButton
              label="Download"
              onClick={handleDownloadMenuClick}
              disabled={disableExport || isReadOnly}
            >
              <DownloadIcon />
            </ActionButton>

            {isExportMenuOpen && !disableExport && !isReadOnly ? (
              <div
                className="absolute right-0 top-full z-50 mt-1 flex shrink-0 flex-col gap-[3px] rounded-[8px] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] shadow-dropdown"
                style={{ width: "105px", height: "73px" }}
                role="menu"
                aria-label="Download"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportOptionClick("csv")}
                  className="flex shrink-0 items-center rounded-[6px] bg-transparent px-3 text-left font-['Graphik'] text-[14px] font-normal leading-[18px] text-[color:var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-muted)]"
                  style={{ height: "35px" }}
                >
                  CSV
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleExportOptionClick("pdf")}
                  className="flex shrink-0 items-center rounded-[6px] bg-transparent px-3 text-left font-['Graphik'] text-[14px] font-normal leading-[18px] text-[color:var(--color-text-primary)] transition-colors hover:bg-[var(--color-bg-muted)]"
                  style={{ height: "35px" }}
                >
                  PDF
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectActivityLogHeader;
