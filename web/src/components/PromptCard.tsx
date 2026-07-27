import { Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { useTranslation } from "react-i18next";
import { LuLock } from "react-icons/lu";
import { FiMoreVertical } from "react-icons/fi";
import { FaRegUser } from "react-icons/fa6";

import Stars from "/images/stars.svg";
import Journey from "/images/journey.svg";
import { CgLoadbarDoc } from "react-icons/cg";

type PromptCardMenuItem = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
};

interface PromptCardProps {
  variant: "journey" | "prompt";
  title?: string;
  description: string;
  chips: string[];
  visibility?: "Public" | "Private";
  status?:
    | "Published"
    | "Pending Approval"
    | "Pending Removal"
    | "Rejected"
    | "Disabled";
  menuActions?: PromptCardMenuItem[];
  onViewComments?: () => void;
  onClick: () => void;
  disabled?: boolean;
  disabledReason?: string;
  version?: number | null;
  sourceType?: string | null;
}

const toText = (value: unknown, fallback = ""): string => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const v = value as { label?: unknown; value?: unknown };
    if (typeof v.label === "string") return v.label;
    if (typeof v.value === "string") return v.value;
  }
  return fallback;
};

const formatSourceType = (sourceType?: string | null): string | null => {
  const value = sourceType?.trim();
  if (!value) return null;

  const normalized = value.toLowerCase().replace(/[\s_]+/g, "-");
  if (normalized === "ai-generated") return "AI-generated";
  if (normalized === "user-created") return "User-created";

  return value;
};

const PromptCard: React.FC<PromptCardProps> = ({
  variant,
  title,
  description,
  chips,
  visibility,
  status,
  menuActions = [],
  onViewComments,
  onClick,
  disabled = false,
  disabledReason,
  version,
  sourceType,
}) => {
  const { t } = useTranslation("pages");
  const { t: tCommon } = useTranslation("common");
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = React.useState(false);
  const [isOverflowing, setIsOverflowing] = React.useState(false);
  const [visibleChipCount, setVisibleChipCount] = React.useState(chips.length);
  const descriptionRef = React.useRef<HTMLDivElement>(null);
  const templateMenuRef = React.useRef<HTMLSpanElement>(null);
  const chipRowRef = React.useRef<HTMLDivElement>(null);
  const chipMeasureRef = React.useRef<HTMLDivElement>(null);
  const chipResizeRafRef = React.useRef<number | null>(null);
  const visibleChipCountRef = React.useRef(chips.length);
  const resizeTimeoutRef = React.useRef<NodeJS.Timeout>();

  const visibleChips = chips.slice(0, visibleChipCount);
  const hiddenChips = chips.slice(visibleChipCount);
  const extraChipCount = Math.max(chips.length - visibleChips.length, 0);
  const sourceTypeLabel =
    variant === "journey" ? formatSourceType(sourceType) : null;
  const normalizedTitle = toText(title);
  const headerTitle =
    normalizedTitle.trim() ||
    (variant === "journey" ? t("promptCard?.journeyName") : t("promptCard?.promptName"));
  const iconSrc = variant === "journey" ? Journey : Stars;
  const hasTemplateMeta = Boolean(visibility || status);
  const statusClass = status?.toLowerCase().replace(/\s+/g, "-");
  const hasTemplateMenuAction = menuActions.length > 0;
  const shouldShowCommentsButton =
    status === "Rejected" ||
    status === "Pending Removal" ||
    (status === "Disabled" && visibility === "Public");
  const localizedStatus = status
    ? tCommon(
        `promptLibraryFilters?.templateStatus?.${
          status === "Published"
            ? "published"
            : status === "Pending Approval"
              ? "pendingApproval"
              : status === "Pending Removal"
                ? "pendingRemoval"
                : status === "Rejected"
                  ? "rejected"
                  : "disabled"
        }`,
        { defaultValue: status },
      )
    : undefined;
  const localizedVisibility = visibility
    ? tCommon(
        `promptLibraryFilters?.templateVisibility?.${
          visibility === "Public" ? "public" : "private"
        }`,
        { defaultValue: visibility },
      )
    : undefined;

  React.useEffect(() => {
    visibleChipCountRef.current = visibleChipCount;
  }, [visibleChipCount]);

  const updateVisibleChipCount = React.useCallback((): void => {
    // Debounce rapid calls to prevent excessive state updates
    if (chipResizeRafRef.current !== null) {
      return;
    }

    chipResizeRafRef.current = requestAnimationFrame(() => {
      chipResizeRafRef.current = null;
      _updateVisibleChipCountImpl();
    });
  }, []);

  const _updateVisibleChipCountImpl = React.useCallback((): void => {
    const chipRow = chipRowRef.current;
    const chipMeasure = chipMeasureRef.current;

    if (!chipRow || !chipMeasure) {
      setVisibleChipCount(chips.length);
      return;
    }

    const availableWidth = chipRow.getBoundingClientRect().width;
    if (availableWidth <= 0) {
      setVisibleChipCount(chips.length);
      return;
    }

    const chipWidths = Array.from(
      chipMeasure.querySelectorAll<HTMLElement>("[data-chip-measure='item']"),
    ).map((element) => element.offsetWidth);

    const countChipWidths = new Map<number, number>();
    chipMeasure
      .querySelectorAll<HTMLElement>("[data-chip-measure='count']")
      .forEach((element) => {
        const countValue = Number(element.dataset.count);
        if (Number.isFinite(countValue)) {
          countChipWidths.set(countValue, element.offsetWidth);
        }
      });

    const prefixChipWidths = new Array(chipWidths.length + 1).fill(0);
    for (let i = 0; i < chipWidths.length; i += 1) {
      prefixChipWidths[i + 1] = prefixChipWidths[i] + chipWidths[i];
    }

    const gap = 8;
    for (
      let nextVisibleCount = chips.length;
      nextVisibleCount >= 0;
      nextVisibleCount -= 1
    ) {
      const hiddenCount = chips.length - nextVisibleCount;
      const visibleWidth = prefixChipWidths[nextVisibleCount];
      const visibleGaps =
        nextVisibleCount > 1 ? (nextVisibleCount - 1) * gap : 0;
      const countChipWidth =
        hiddenCount > 0 ? (countChipWidths.get(hiddenCount) ?? 0) : 0;
      const countChipGap = hiddenCount > 0 && nextVisibleCount > 0 ? gap : 0;
      const totalWidth =
        visibleWidth + visibleGaps + countChipWidth + countChipGap;

      // Allow a tiny tolerance for sub-pixel rounding differences.
      if (totalWidth <= availableWidth + 1) {
        if (visibleChipCountRef.current !== nextVisibleCount) {
          visibleChipCountRef.current = nextVisibleCount;
          setVisibleChipCount(nextVisibleCount);
        }
        return;
      }
    }

    if (visibleChipCountRef.current !== 0) {
      visibleChipCountRef.current = 0;
      setVisibleChipCount(0);
    }
  }, [chips]);

  // Check if text is overflowing - only on description change
  React.useEffect(() => {
    const element = descriptionRef.current;
    if (!element) {
      setIsOverflowing(false);
      return;
    }

    const checkOverflow = (): void => {
      setIsOverflowing(element.scrollHeight > element.clientHeight);
    };

    // Check immediately after render
    checkOverflow();

    // Debounced resize listener for responsive updates
    const handleResize = (): void => {
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }
      resizeTimeoutRef.current = setTimeout(checkOverflow, 150);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
      }
    };
  }, [description]);

  React.useEffect(() => {
    if (!isTemplateMenuOpen) {
      return;
    }

    const handleClickOutside = (event: MouseEvent): void => {
      if (
        templateMenuRef.current &&
        !templateMenuRef.current.contains(event.target as Node)
      ) {
        setIsTemplateMenuOpen(false);
      }
    };

    document.addEventListener("click", handleClickOutside);
    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [isTemplateMenuOpen]);

  React.useEffect(() => {
    updateVisibleChipCount();

    const chipRow = chipRowRef.current;
    if (!chipRow || typeof ResizeObserver === "undefined") {
      return;
    }

    // Debounce ResizeObserver callbacks to batch updates
    let resizeTimeout: NodeJS.Timeout | null = null;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimeout) {
        clearTimeout(resizeTimeout);
      }
      // Wait 50ms before recalculating to batch rapid resizes
      resizeTimeout = setTimeout(() => {
        updateVisibleChipCount();
        resizeTimeout = null;
      }, 50);
    });

    resizeObserver.observe(chipRow);

    return () => {
      if (resizeTimeout) {
        clearTimeout(resizeTimeout);
      }
      if (chipResizeRafRef.current !== null) {
        cancelAnimationFrame(chipResizeRafRef.current);
        chipResizeRafRef.current = null;
      }
      resizeObserver.disconnect();
    };
  }, [updateVisibleChipCount]);

  const handleToggleExpanded = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation();
      setIsExpanded((prev) => !prev);
    },
    [],
  );

  const handleCardKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>): void => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
      }
    },
    [onClick],
  );

  const handleTemplateMenuClick = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>): void => {
      e.stopPropagation();
      if (hasTemplateMenuAction) {
        setIsTemplateMenuOpen((current) => !current);
      }
    },
    [hasTemplateMenuAction],
  );

  const handleTemplateMenuAction = React.useCallback(
    (
      e: React.MouseEvent<HTMLButtonElement>,
      action: PromptCardMenuItem,
    ): void => {
      e.stopPropagation();
      action.onClick();
      setIsTemplateMenuOpen(false);
    },
    [],
  );

  const shouldShowSeeMore = isOverflowing;

  return (
    <article
      className={`prompt-card-shell is-${variant}${disabled ? " is-disabled" : ""}`}
      title={disabled && disabledReason ? disabledReason : undefined}
    >
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        className="prompt-card h-full"
        onClick={disabled ? undefined : onClick}
        onKeyDown={disabled ? undefined : handleCardKeyDown}
        aria-disabled={disabled}
        style={
          disabled
            ? { cursor: "not-allowed", opacity: 0.5, pointerEvents: "none" }
            : undefined
        }
      >
        {hasTemplateMeta ? (
          <div className="prompt-card-template-meta">
            <span className="prompt-card-template-icon-wrap">
              <img
                src={iconSrc}
                alt=""
                className="prompt-card-icon object-contain"
                width={24}
                height={24}
              />
            </span>
            <div className="prompt-card-template-actions">
              {status && (
                <span className={`prompt-card-status is-${statusClass}`}>
                  <span className="prompt-card-status-dot" aria-hidden="true" />
                  {localizedStatus}
                </span>
              )}
              <div className="flex items-center ml-1 border-l border-[var(--color-border-default)]">
                {shouldShowCommentsButton && (
                  <button
                    type="button"
                    role="menuitem"
                    className="flex w-full items-center gap-2 rounded-md px-1 text-left text-sm text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-subtle)]"
                    disabled={!onViewComments}
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewComments?.();
                    }}
                  >
                    <CgLoadbarDoc />
                  </button>
                )}
                {hasTemplateMenuAction && (
                  <span className="prompt-card-menu" ref={templateMenuRef}>
                    <button
                      type="button"
                      className="prompt-card-menu-btn"
                      aria-label="Template actions"
                      aria-expanded={isTemplateMenuOpen}
                      onClick={handleTemplateMenuClick}
                    >
                      <FiMoreVertical aria-hidden="true" />
                    </button>
                    {isTemplateMenuOpen && (
                      <span className="prompt-card-menu-popover">
                        {menuActions.map((action) => (
                          <button
                            key={action.label}
                            type="button"
                            className={`prompt-card-menu-item${action.disabled ? " prompt-card-menu-item--disabled" : ""}`}
                            disabled={action.disabled}
                            onClick={(event) =>
                              handleTemplateMenuAction(event, action)
                            }
                          >
                            {action.label}
                          </button>
                        ))}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <img
            src={iconSrc}
            alt=""
            className="prompt-card-icon object-contain"
            width={24}
            height={24}
          />
        )}
        <Typography className="prompt-card-name text-left text-text-primary">
          {headerTitle}
        </Typography>
        <div
          className={`prompt-card-description-wrap ${isExpanded ? "is-expanded" : ""}`}
        >
          <div
            ref={descriptionRef}
            className="prompt-card-description text-left text-text-secondary"
          >
            <Typography
              variant="body-md"
              className="text-text-secondary !leading-5"
            >
              {description}
            </Typography>
          </div>
          {shouldShowSeeMore && (
            <button
              type="button"
              className="prompt-card-see-more"
              onClick={handleToggleExpanded}
            >
              {isExpanded ? t("promptCard?.seeLess") : t("promptCard?.seeMore")}
            </button>
          )}
        </div>

        <div className="prompt-card-footer-row">
          {visibility && (
            <>
              <span
                className={`prompt-card-visibility-indicator is-${visibility.toLowerCase()}`}
                aria-label={`${localizedVisibility} template`}
                tabIndex={0}
              >
                {visibility === "Public" ? <FaRegUser /> : <LuLock />}
                <span className="prompt-card-visibility-tooltip" role="tooltip">
                  {localizedVisibility}
                </span>
              </span>
              <span
                className="prompt-card-visibility-divider"
                aria-hidden="true"
              />
            </>
          )}
          {variant === "journey" && version !== null && version !== undefined && (
            <span className="prompt-card-status">V{version}</span>
          )}
          {variant === "journey" &&
            version !== null &&
            version !== undefined &&
            sourceTypeLabel && (
              <span
                className="prompt-card-visibility-divider"
                aria-hidden="true"
              />
            )}
          {sourceTypeLabel && (
            <span className="prompt-card-source-type">{sourceTypeLabel}</span>
          )}
          <div
            ref={chipRowRef}
            className="prompt-card-chip-row"
            aria-label={t("promptCard?.cardTagsAria")}
          >
            {visibleChips.map((chip) => (
              <span key={chip} className="prompt-card-chip">
                {chip}
              </span>
            ))}
            {extraChipCount > 0 && (
              <span className="prompt-card-chip-more">
                <span className="prompt-card-chip is-count">
                  +{extraChipCount}
                </span>
                <span className="prompt-card-chip-tooltip" role="tooltip">
                  {hiddenChips.map((chip) => (
                    <span key={chip} className="prompt-card-chip-tooltip-item">
                      {chip}
                    </span>
                  ))}
                </span>
              </span>
            )}
          </div>
        </div>
        <div
          ref={chipMeasureRef}
          aria-hidden="true"
          className="pointer-events-none absolute invisible left-0 top-0 -z-10"
        >
          {chips.map((chip) => (
            <span
              key={`measure-${chip}`}
              data-chip-measure="item"
              className="prompt-card-chip"
            >
              {chip}
            </span>
          ))}
          {Array.from({ length: chips.length }, (_, index) => index + 1).map(
            (count) => (
              <span
                key={`measure-count-${count}`}
                data-chip-measure="count"
                data-count={count}
                className="prompt-card-chip is-count"
              >
                +{count}
              </span>
            ),
          )}
        </div>
      </div>
    </article>
  );
};

export default PromptCard;
