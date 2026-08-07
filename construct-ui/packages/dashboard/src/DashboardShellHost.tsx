import React from 'react';
import './dashboard-shell-fill.css';

/**
 * Height/overflow bridge for dashboard plugin routes inside shell tabular chrome.
 *
 * Playground gets the same treatment via CanvasPage's [data-canvas-shell-host].
 * Dashboard gallery + sibling tabs (EM, AMS, Worklist, User Dashboard) render
 * through LegacyProviders only — without this host, `h-full` / `overflow-auto`
 * on those pages never resolve and scrollbars disappear.
 *
 * CSS (`dashboard-shell-fill.css`) loads with this host only — not via AppLayout.
 */
const hostStyle: React.CSSProperties = {
  flex: '1 1 0%',
  height: '100%',
  width: '100%',
  minHeight: 0,
  minWidth: 0,
  overflow: 'auto',
  display: 'flex',
  flexDirection: 'column',
};

export const DashboardShellHost: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => (
  <div data-dashboard-shell-host="" style={hostStyle}>
    {children}
  </div>
);
