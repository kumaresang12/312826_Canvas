import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

// ═══════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════

export interface DropdownOption {
  id: string;
  label: string;
  value: string;
  disabled?: boolean;
  children?: DropdownOption[];
}

export interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  expandAllByDefault?: boolean;
  onChange: (value: string, option: DropdownOption) => void;
  className?: string;
  id?: string;
  /** Compact pill-style trigger for use in chat input; default 'md' */
  size?: "sm" | "md";
  /** Direction to render dropdown: 'below', 'above', or 'auto' (choose based on viewport space) */
  dropdownDirection?: "above" | "below" | "auto";
  /** Optional class applied to the portal panel */
  panelClassName?: string;
}

interface FlattenedOption {
  option: DropdownOption;
  level: number;
  path: string[];
  isLeaf: boolean;
  parentId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// Helper Functions
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Recursively flattens nested options into a linear list for navigation.
 * Only includes options that are visible (parent is expanded or is root level).
 */
function flattenVisibleOptions(
  options: DropdownOption[],
  expandedNodes: Set<string>,
  level: number = 0,
  path: string[] = [],
  parentId?: string,
): FlattenedOption[] {
  const result: FlattenedOption[] = [];

  for (const option of options) {
    const currentPath = [...path, option.id];
    const hasChildren = option.children && option.children.length > 0;
    const isExpanded = !parentId || expandedNodes.has(parentId);
    const isLeaf = !hasChildren;

    // Only include if parent is expanded (or is root level)
    if (isExpanded) {
      result.push({
        option,
        level,
        path: currentPath,
        isLeaf,
        parentId,
      });
    }

    // Recursively process children if expanded
    if (
      hasChildren &&
      option.children &&
      (expandedNodes.has(option.id) || level === 0)
    ) {
      result.push(
        ...flattenVisibleOptions(
          option.children,
          expandedNodes,
          level + 1,
          currentPath,
          option.id,
        ),
      );
    }
  }

  return result;
}

/**
 * Finds a leaf option by value in the nested structure.
 */
function findLeafOptionByValue(
  options: DropdownOption[],
  value: string,
): DropdownOption | null {
  for (const option of options) {
    if (
      option.value === value &&
      (!option.children || option.children.length === 0)
    ) {
      return option;
    }
    if (option.children) {
      const found = findLeafOptionByValue(option.children, value);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Finds all parent IDs that need to be expanded to show a given option.
 */
function findParentIds(
  options: DropdownOption[],
  targetId: string,
  path: string[] = [],
): string[] {
  for (const option of options) {
    const currentPath = [...path, option.id];
    if (option.id === targetId) {
      // Found the target; return the path (parent IDs) without the target itself
      return path;
    }
    if (option.children) {
      // Check if target is in children
      const found = findParentIds(option.children, targetId, currentPath);
      if (found.length > 0) {
        // Found in descendants; return current path (includes this option as parent)
        return currentPath;
      }
    }
  }
  return [];
}

/**
 * Gets the single leaf option if there's only one selectable option.
 */
function getSingleLeafOption(options: DropdownOption[]): DropdownOption | null {
  const leafOptions: DropdownOption[] = [];
  const collectLeaves = (opts: DropdownOption[]) => {
    for (const option of opts) {
      if (!option.children || option.children.length === 0) {
        leafOptions.push(option);
      } else {
        collectLeaves(option.children);
      }
    }
  };
  collectLeaves(options);
  return leafOptions.length === 1 ? leafOptions[0] : null;
}

function getExpandableIds(options: DropdownOption[]): string[] {
  const ids: string[] = [];
  const walk = (opts: DropdownOption[]) => {
    for (const option of opts) {
      if (option.children && option.children.length > 0) {
        ids.push(option.id);
        walk(option.children);
      }
    }
  };
  walk(options);
  return ids;
}

// ═══════════════════════════════════════════════════════════════════════════
// Chevron Icon Component
// ═══════════════════════════════════════════════════════════════════════════

const ChevronIcon: React.FC<{ isExpanded: boolean; className?: string }> = ({
  isExpanded,
  className = "",
}) => (
  <svg
    className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? "rotate-90" : ""} ${className}`}
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M9 5l7 7-7 7"
    />
  </svg>
);

// ═══════════════════════════════════════════════════════════════════════════
// Main Dropdown Component
// ═══════════════════════════════════════════════════════════════════════════

export const Dropdown: React.FC<DropdownProps> = ({
  options,
  value,
  placeholder = "Select",
  disabled = false,
  searchable = false,
  expandAllByDefault = false,
  onChange,
  className = "",
  id,
  size = "md",
  dropdownDirection = "auto",
  panelClassName = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [highlightedIndex, setHighlightedIndex] = useState<number | undefined>(
    undefined,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [_effectiveDirection, setEffectiveDirection] = useState<
    "above" | "below"
  >("below");
  const [dropdownPosition, setDropdownPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const allExpandableIds = useMemo(() => getExpandableIds(options), [options]);

  // Find selected option
  const selectedOption = useMemo(() => {
    if (!value) return null;
    return findLeafOptionByValue(options, value);
  }, [options, value]);

  // Filter options based on search query
  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) {
      return options;
    }

    const query = searchQuery.toLowerCase().trim();
    const filterOptions = (opts: DropdownOption[]): DropdownOption[] => {
      const result: DropdownOption[] = [];
      for (const opt of opts) {
        const optLabelStr = typeof opt.label === 'string' ? opt.label : String(opt.label);
        const matchesSearch = optLabelStr.toLowerCase().includes(query);
        const filteredChildren = opt.children
          ? filterOptions(opt.children)
          : undefined;
        const hasMatchingChildren =
          filteredChildren && filteredChildren.length > 0;

        if (matchesSearch || hasMatchingChildren) {
          result.push({
            ...opt,
            children: filteredChildren,
          });
        }
      }
      return result;
    };

    return filterOptions(options);
  }, [options, searchQuery, searchable]);

  // Flatten visible options for keyboard navigation
  const visibleOptions = useMemo(() => {
    return flattenVisibleOptions(filteredOptions, expandedNodes);
  }, [filteredOptions, expandedNodes]);

  // Filter visible options by search (if searchable)
  const filteredVisibleOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) {
      return visibleOptions;
    }
    // When searching, show all matching options regardless of expansion
    const query = searchQuery.toLowerCase().trim();
    const flattenAll = (
      opts: DropdownOption[],
      level: number = 0,
      path: string[] = [],
      parentId?: string,
    ): FlattenedOption[] => {
      const result: FlattenedOption[] = [];
      for (const option of opts) {
        const currentPath = [...path, option.id];
        const hasChildren = option.children && option.children.length > 0;
        const isLeaf = !hasChildren;
        const labelStr = typeof option.label === 'string' ? option.label : String(option.label);
      const matches = labelStr.toLowerCase().includes(query);

        if (
          matches ||
          (hasChildren &&
            option.children &&
            option.children.some((child) => {
              const childLabelStr = typeof child.label === 'string' ? child.label : String(child.label);
              return childLabelStr.toLowerCase().includes(query);
            }))
        ) {
          result.push({
            option,
            level,
            path: currentPath,
            isLeaf,
            parentId,
          });
        }

        if (hasChildren && option.children) {
          result.push(
            ...flattenAll(option.children, level + 1, currentPath, option.id),
          );
        }
      }
      return result;
    };
    return flattenAll(filteredOptions);
  }, [visibleOptions, searchQuery, searchable, filteredOptions]);

  // Calculate dropdown position and auto direction when opening
  const DROPDOWN_MAX_HEIGHT = 320;
  const GAP = 4;
  useEffect(() => {
    if (isOpen && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - rect.bottom - GAP;
      const useAbove =
        dropdownDirection === "above" ||
        (dropdownDirection === "auto" && spaceBelow < DROPDOWN_MAX_HEIGHT);

      if (useAbove) {
        setEffectiveDirection("above");
        setDropdownPosition({
          bottom: viewportHeight - rect.top + GAP,
          left: rect.left,
          width: rect.width,
        });
      } else {
        setEffectiveDirection("below");
        setDropdownPosition({
          top: rect.bottom + GAP,
          left: rect.left,
          width: rect.width,
        });
      }
    }
  }, [isOpen, dropdownDirection]);

  // Auto-expand parents of selected option on mount
  useEffect(() => {
    if (expandAllByDefault) {
      setExpandedNodes(new Set(allExpandableIds));
      return;
    }

    if (value && selectedOption) {
      const parentIds = findParentIds(options, selectedOption.id);
      if (parentIds.length > 0) {
        setExpandedNodes(new Set(parentIds));
      }
    }
  }, [value, selectedOption, options, expandAllByDefault, allExpandableIds]);

  // Handle click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchQuery("");
        setHighlightedIndex(undefined);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen && searchable && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen, searchable]);

  useEffect(() => {
    if (
      highlightedIndex !== undefined &&
      optionRefs.current.has(highlightedIndex)
    ) {
      optionRefs.current.get(highlightedIndex)?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [highlightedIndex]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (disabled) return;

      switch (event.key) {
        case "Enter":
        case " ": {
          if (!isOpen) {
            event.preventDefault();
            setIsOpen(true);
          } else if (highlightedIndex !== undefined) {
            event.preventDefault();
            const highlighted = filteredVisibleOptions[highlightedIndex];
            if (
              highlighted &&
              highlighted.isLeaf &&
              !highlighted.option.disabled
            ) {
              handleSelect(highlighted.option);
            } else if (
              highlighted &&
              !highlighted.isLeaf &&
              !expandAllByDefault
            ) {
              handleToggleExpand(highlighted.option.id);
            }
          }
          break;
        }
        case "Escape": {
          if (isOpen) {
            event.preventDefault();
            setIsOpen(false);
            setSearchQuery("");
            setHighlightedIndex(undefined);
            triggerRef.current?.focus();
          }
          break;
        }
        case "ArrowDown": {
          event.preventDefault();
          if (!isOpen) {
            setIsOpen(true);
          } else {
            setHighlightedIndex((prev) => {
              const next =
                prev === undefined
                  ? 0
                  : Math.min(prev + 1, filteredVisibleOptions.length - 1);
              return next;
            });
          }
          break;
        }
        case "ArrowUp": {
          event.preventDefault();
          if (isOpen) {
            setHighlightedIndex((prev) => {
              if (prev === undefined || prev === 0) return 0;
              return prev - 1;
            });
          }
          break;
        }
        case "Tab": {
          if (isOpen) {
            setIsOpen(false);
            setSearchQuery("");
            setHighlightedIndex(undefined);
          }
          break;
        }
      }
    },
    [isOpen, highlightedIndex, filteredVisibleOptions, disabled],
  );

  const handleToggleExpand = useCallback((nodeId: string) => {
    if (expandAllByDefault) return;
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const handleSelect = useCallback(
    (option: DropdownOption) => {
      if (option.disabled || (option.children && option.children.length > 0)) {
        return;
      }
      onChange(option.value, option);
      setIsOpen(false);
      setSearchQuery("");
      setHighlightedIndex(undefined);
      triggerRef.current?.focus();
    },
    [onChange],
  );

  const handleTriggerClick = () => {
    if (!disabled) {
      setIsOpen((prev) => !prev);
      if (!isOpen) {
        setHighlightedIndex(undefined);
      }
    }
  };

  const displayText = selectedOption ? (typeof selectedOption.label === 'string' ? selectedOption.label : String(selectedOption.label)) : placeholder;
  const hasOptions = filteredOptions.length > 0;

  // Check if there's only one selectable option
  const singleLeafOption = useMemo(() => {
    return getSingleLeafOption(filteredOptions);
  }, [filteredOptions]);

  // Auto-select the single option if no value is set
  useEffect(() => {
    if (singleLeafOption && !singleLeafOption.disabled && !disabled && !value) {
      onChange(singleLeafOption.value, singleLeafOption);
    }
  }, [singleLeafOption, disabled, value, onChange]);

  // Render dropdown panel
  const renderDropdownPanel = () => {
    if (!isOpen || !dropdownPosition) return null;

    const panel = (
      <div
        ref={dropdownRef}
        id={id ? `${id}-listbox` : undefined}
        className={`fixed bg-[var(--color-bg-white)] border border-border-default rounded-md shadow-dropdown overflow-hidden z-dropdown text-left ${panelClassName}`}
        style={{
          ...(dropdownPosition.top !== undefined
            ? { top: `${dropdownPosition.top}px` }
            : {}),
          ...(dropdownPosition.bottom !== undefined
            ? { bottom: `${dropdownPosition.bottom}px` }
            : {}),
          left: `${dropdownPosition.left}px`,
          minWidth: `${dropdownPosition.width}px`,
          maxWidth: "400px",
          maxHeight: "320px",
        }}
        role="listbox"
        aria-label="Dropdown options"
      >
        {searchable && (
          <div className="p-spacing-sm border-b border-border-default">
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHighlightedIndex(undefined);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search options..."
              className="w-full px-spacing-sm py-spacing-xs text-body-md text-text-primary bg-[var(--color-bg-white)] border border-border-default rounded-md focus:outline-none focus:ring-2 focus:ring-border-focus focus:ring-offset-0"
            />
          </div>
        )}

        <div className="relative">
          <div className="overflow-y-auto max-h-[230px] pr-3">
            {!hasOptions ? (
              <div className="px-spacing-md py-spacing-lg text-body-md text-text-tertiary text-center">
                No options available
              </div>
            ) : filteredVisibleOptions.length === 0 ? (
              <div className="px-spacing-md py-spacing-lg text-body-md text-text-tertiary text-center">
                No results found
              </div>
            ) : (
              filteredVisibleOptions.map((flattened, index) => {
                const { option, level, isLeaf } = flattened;
                const isSelected = value === option.value;
                const isHighlighted = highlightedIndex === index;
                const isExpanded = expandedNodes.has(option.id);
                const hasChildren =
                  option.children && option.children.length > 0;
                const indentLevel = Math.min(level, 4); // Cap indentation at 4 levels

                const nextItem = filteredVisibleOptions[index + 1];
                const showGroupDivider =
                  expandAllByDefault &&
                  isLeaf &&
                  nextItem !== undefined &&
                  nextItem.level === 0;

                return (
                  <React.Fragment key={option.id}>
                    <div
                      key={option.id}
                      ref={(el) => {
                        if (el) {
                          optionRefs.current.set(index, el);
                        } else {
                          optionRefs.current.delete(index);
                        }
                      }}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled}
                      className={`
                    flex items-center justify-start gap-spacing-sm px-spacing-md py-spacing-sm
                    text-body-md text-text-primary text-left
                    transition-colors duration-150
                    ${!expandAllByDefault || isLeaf ? "cursor-pointer" : "cursor-default"}
                    ${option.disabled ? "opacity-50 cursor-not-allowed" : ""}
                    ${!isLeaf && !expandAllByDefault ? "cursor-pointer" : ""}
                    ${isHighlighted && !option.disabled ? "bg-bg-hover" : ""}
                    ${isSelected && isLeaf ? "bg-bg-hover-light" : ""}
                    ${!isLeaf ? "font-semibold" : ""}
                  `}
                      style={{
                        paddingLeft: `calc(var(--spacing-md) + ${indentLevel * 1.25}rem)`,
                      }}
                      onClick={() => {
                        if (option.disabled) return;
                        if (isLeaf) {
                          handleSelect(option);
                        } else if (!expandAllByDefault) {
                          handleToggleExpand(option.id);
                        }
                      }}
                      onMouseEnter={() => {
                        if (
                          !option.disabled &&
                          (!expandAllByDefault || isLeaf)
                        ) {
                          setHighlightedIndex(index);
                        }
                      }}
                    >
                      {hasChildren && !expandAllByDefault && (
                        <span className="flex-shrink-0 text-text-tertiary">
                          <ChevronIcon isExpanded={isExpanded} />
                        </span>
                      )}
                      <span
                        className={`flex-1 truncate text-left ${isSelected && isLeaf ? "font-medium" : ""}`}
                        title={typeof option.label === 'string' ? option.label : String(option.label)}
                      >
                        {typeof option.label === 'string' ? option.label : String(option.label)}
                      </span>
                      {isSelected && isLeaf && (
                        <span
                          className="flex-shrink-0 text-primary"
                          aria-label="Selected"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    {showGroupDivider && (
                      <hr className="my-0 mx-[10px] border-0 border-t border-zinc-200" />
                    )}
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>
      </div>
    );

    return createPortal(panel, document.body);
  };

  return (
    <div className={`relative w-full ${className}`} id={id}>
      <div
        ref={triggerRef}
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={id ? `${id}-listbox` : undefined}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleKeyDown}
        onClick={handleTriggerClick}
        className={`
          w-full
          ${size === "sm" ? "h-8 px-3 py-0 rounded-md bg-bg-hover text-[14px] leading-none gap-1.5" : "h-[2.5rem] sm:h-[2.75rem] md:h-[3rem] px-spacing-md py-spacing-sm rounded-md bg-[var(--color-bg-white)] border border-border-default text-body-md gap-spacing-sm"}
          ${size === "md" ? "border border-border-default" : "border border-transparent"}
          ${size === "sm" ? "text-text-secondary dark:text-text-primary" : "text-text-primary"}
          flex items-center justify-between
          transition-colors duration-150
          focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus focus-visible:ring-offset-2
          ${disabled ? "opacity-60 cursor-not-allowed bg-bg-muted" : `cursor-pointer ${!isOpen ? "hover:border-border-focus" : ""}`}
          ${isOpen ? "border-border-focus" : ""}
        `}
      >
        <span
          className={`flex-1 truncate text-left leading-none ${
            size === "sm"
              ? "text-text-secondary dark:text-text-primary"
              : !selectedOption
                ? "text-text-tertiary"
                : ""
          }`}
        >
          {displayText}
        </span>
        <span
          className={`flex-shrink-0 ${size === "sm" ? "text-text-secondary" : "text-text-tertiary"}`}
        >
          <svg
            className={`w-4 h-4 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </span>
      </div>
      {renderDropdownPanel()}
    </div>
  );
};

export default Dropdown;
