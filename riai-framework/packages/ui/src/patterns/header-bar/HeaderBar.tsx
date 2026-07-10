import React from 'react';
import './HeaderBar.css';

export interface HeaderBarProps {
  /** Brand/left region (typically the logo) */
  left?: React.ReactNode;
  /** Optional center region (e.g. search, breadcrumbs) */
  center?: React.ReactNode;
  /** Action/right region (theme toggle, notifications, user, etc.) */
  right?: React.ReactNode;
  className?: string;
  'aria-label'?: string;
}

/**
 * Presentational slotted header bar — left / center / right regions.
 *
 * Purpose-built for an undecided UX: it owns ONLY the bar layout + chrome
 * styling (height, padding, border). The shell decides what goes in each slot,
 * so the header can be rearranged or restyled without rewriting wiring. Swap
 * the whole thing by passing a different `header` to <Layout/>, or recompose
 * the slots here.
 */
export const HeaderBar: React.FC<HeaderBarProps> = ({
  left,
  center,
  right,
  className,
  'aria-label': ariaLabel = 'Primary navigation',
}) => (
  <nav
    aria-label={ariaLabel}
    className={['canvas-header-bar', className].filter(Boolean).join(' ')}
  >
    <div className="canvas-header-bar__left">{left}</div>
    {center != null && <div className="canvas-header-bar__center">{center}</div>}
    <div className="canvas-header-bar__right">{right}</div>
  </nav>
);
