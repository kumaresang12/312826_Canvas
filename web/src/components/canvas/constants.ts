import type React from 'react';

/** Default bottom step-configuration panel height (vh). */
export const BOTTOM_PANEL_HEIGHT_DEFAULT_VH = 50;
export const BOTTOM_PANEL_HEIGHT_MIN_VH = 20;
export const BOTTOM_PANEL_HEIGHT_MAX_VH = 75;

export const PROJECT_PANEL_HEIGHT_DEFAULT_PX = 426;
export const PROJECT_PANEL_HEIGHT_MIN_PX = 426;
export const PROJECT_PANEL_HEIGHT_MAX_PERCENT = 60;

export const CONTENT_PANEL_HEIGHT_DEFAULT_VH = 20;
/** In Preview mode, content panel opens at min height (35vh) and can be extended up to 75vh via drag. */
export const CONTENT_PANEL_HEIGHT_MIN_VH = 35;
export const CONTENT_PANEL_HEIGHT_MAX_VH = 75;

/** Shared height for embedded full-page tabs (marketplace, projects, etc.). */
export const CANVAS_EMBEDDED_PANEL_HEIGHT: React.CSSProperties = {
  height: 'calc(var(--viewport-height, 100vh) - var(--size-header-height))',
};
