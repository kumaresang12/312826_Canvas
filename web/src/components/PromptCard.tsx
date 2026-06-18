import { Typography } from "@reinvention-ai/canvas-core";
import React from "react";
import { useTranslation } from "react-i18next";

import Stars from "/images/stars.svg";
import Journey from "/images/journey.svg";

interface PromptCardProps {
  variant: "journey" | "prompt";
  title?: string;
  description: string;
  chips: string[];
  onClick: () => void;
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

const PromptCard: React.FC<PromptCardProps> = ({
  variant,
  title,
  description,
  chips,
  onClick,
}) => {
  const { t } = useTranslation("pages");
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isOverflowing, setIsOverflowing] = React.useState(false);
  const [visibleChipCount, setVisibleChipCount] = React.useState(chips.length);
  const descriptionRef = React.useRef<HTMLDivElement>(null);
  const chipRowRef = React.useRef<HTMLDivElement>(null);
  const chipMeasureRef = React.useRef<HTMLDivElement>(null);
  const chipResizeRafRef = React.useRef<number | null>(null);
  const visibleChipCountRef = React.useRef(chips.length);
  const resizeTimeoutRef = React.useRef<NodeJS.Timeout>();

  const visibleChips = chips.slice(0, visibleChipCount);
  const hiddenChips = chips.slice(visibleChipCount);
  const extraChipCount = Math.max(chips.length - visibleChips.length, 0);
  const normalizedTitle = toText(title);
  const headerTitle =
    normalizedTitle.trim() ||
    (variant === "journey" ? t("promptCard?.journeyName") : t("promptCard?.promptName"));
  const iconSrc = variant === "journey" ? Journey : Stars;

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

  const shouldShowSeeMore = isOverflowing;

  return (
    <article className={`prompt-card-shell is-${variant}`}>
      <div
        role="button"
        tabIndex={0}
        className="prompt-card h-full"
        onClick={onClick}
        onKeyDown={handleCardKeyDown}
      >
        <img
          src={iconSrc}
          alt=""
          className="prompt-card-icon object-contain"
          width={24}
          height={24}
        />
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
