import { Typography } from "@reinvention-ai/canvas-core";
import React from "react";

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
  const [isExpanded, setIsExpanded] = React.useState(false);
  const visibleChips = chips.slice(0, 2);
  const hiddenChips = chips.slice(2);
  const extraChipCount = Math.max(chips.length - visibleChips.length, 0);
  const normalizedTitle = toText(title);
  const headerTitle =
    normalizedTitle.trim() || (variant === "journey" ? "Journey Name" : "Prompt Name");
  const iconSrc = variant === "journey" ? Journey : Stars;

  return (
    <article className={`prompt-card-shell is-${variant}`}>
      <button type="button" className="prompt-card h-full" onClick={onClick}>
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
          <Typography
            variant="body-md"
            className="prompt-card-description text-left text-text-secondary"
          >
            {description}
          </Typography>
          <button
            type="button"
            className="prompt-card-see-more"
            onClick={(e) => {
              e.stopPropagation();
              setIsExpanded((prev) => !prev);
            }}
          >
            {isExpanded ? "See less" : "See more"}
          </button>
        </div>

        <div className="prompt-card-chip-row" aria-label="Card tags">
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
      </button>
    </article>
  );
};

export default PromptCard;
