import React from 'react';
import './PromptCard.css';

// ── stars-01 icon — exact path data from @untitledui/icons Stars01.mjs ───────
//
// Two sub-paths rendered with STROKE (not fill), matching the Untitled UI
// Stars01 source: fill="none", strokeWidth=2, strokeLinecap/join="round".
//
// From the Figma screenshot (node 18428:236560):
//   Small sparkle — center (6.5, 17.5) in 24px grid, LEFT side  → TEAL stroke
//   Large sparkle — center (15, 9)    in 24px grid, RIGHT side → GOLD stroke
//
// Render order: gold first (bottom), teal on top so teal shows in overlap area.

const StarsIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    width="31"
    height="31"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      {/*
       * Gradient for the large sparkle stroke.
       * userSpaceOnUse — coordinates map to the 24px viewBox.
       * Large star bounds: x 8→22, y 2→16.
       * Direction: bottom-left (teal #46AFB8) → top-right (#D9A439)
       *   so left & bottom strokes → teal, top & right strokes → gold.
       */}
      <linearGradient
        id="prompt-star-grad"
        gradientUnits="userSpaceOnUse"
        x1="8"  y1="16"
        x2="22" y2="2"
      >
        <stop offset="0%" stopColor="#46AFB8" />
        <stop offset="100%" stopColor="#D9A439" />
      </linearGradient>
    </defs>
    {/* Large sparkle — teal→gold gradient stroke, bottom layer */}
    <path
      stroke="url(#prompt-star-grad)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15 2l1.179 3.064c.282.734.423 1.1.642 1.409a3 3 0 0 0 .706.706c.309.22.675.36 1.409.642L22 9l-3.064 1.179c-.734.282-1.1.423-1.409.642a3 3 0 0 0-.706.706c-.22.309-.36.675-.642 1.409L15 16l-1.179-3.064c-.282-.734-.423-1.1-.642-1.409a3 3 0 0 0-.706-.706c-.309-.22-.675-.36-1.409-.642L8 9l3.064-1.179c.734-.282 1.1-.423 1.409-.642a3 3 0 0 0 .706-.706c.22-.309.36-.675.642-1.409Z"
    />
    {/* Small sparkle — teal stroke, top layer */}
    <path
      stroke="#46B0B9"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M6.5 13l.784 1.569c.266.53.399.796.576 1.026a3 3 0 0 0 .545.545c.23.177.495.31 1.026.575L11 17.5l-1.569.785c-.53.265-.796.398-1.026.575a3 3 0 0 0-.545.545c-.177.23-.31.495-.576 1.026L6.5 22l-.784-1.569c-.266-.53-.399-.796-.576-1.026a3 3 0 0 0-.545-.545c-.23-.177-.495-.31-1.026-.575L2 17.5l1.569-.785c.53-.265.796-.398 1.026-.575a3 3 0 0 0 .545-.545c.177-.23.31-.495.576-1.026L6.5 13Z"
    />
  </svg>
);

// ── Props ────────────────────────────────────────────────────────────────────────

export interface PromptCardProps {
  /** Plain text before the medium-weight span. */
  titlePrefix?: string;
  /** Medium-weight (500) portion of the headline. */
  titleEmphasis?: string;
  /** Plain text after the medium-weight span. */
  titleSuffix?: string;
  /** Optional click handler — e.g. to apply the prompt. */
  onClick?: () => void;
  /** @deprecated kept for backward compatibility. */
  headerLabel?: string;
  /** @deprecated kept for backward compatibility. */
  showHeader?: boolean;
  className?: string;
}

/**
 * PromptCard
 *
 * Implements Figma node 17639:100600 from AI-Reinvention-UIUX.
 * White card — subtle gray border, 16 px radius, dual-tone sparkle icon.
 */
export const PromptCard: React.FC<PromptCardProps> = ({
  textContent = 'Identify the next best move for your client and account',
  onClick,
  headerLabel,
  showHeader = false,
  className,
}) => {
  const rootClass = [
    'prompt-card',
    onClick ? 'prompt-card--clickable' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      className={rootClass}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); }
          : undefined
      }
      data-node-id="17639:100600"
    >
      {showHeader && headerLabel && (
        <header className="prompt-card__header">
          <p className="prompt-card__header-label">{headerLabel}</p>
          <div className="prompt-card__divider" />
        </header>
      )}

      <div className="prompt-card__content">
        <StarsIcon className="prompt-card__icon" />
        <p className="prompt-card__title">
          <span className="prompt-card__text">{textContent}</span>          
        </p>
      </div>
    </article>
  );
};

export default PromptCard;
