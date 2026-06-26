import React from "react";
import { Link } from "react-router-dom";
import {
  cx,
  NotificationBell,
  SupportIcon,
  ThemeToggleButton,
  useTheme,
} from "@riai/canvas-ui";
import { useBranding } from "../../branding/BrandingContext";
import type { ShellSupportConfig } from "../../branding/BrandingContext";

const supportLinkStyles = cx(
  "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-text-secondary",
  "transition-colors hover:bg-bg-secondary hover:text-text-primary",
);

/** Support link — router Link for internal paths, plain anchor for external URLs. */
const SupportLink: React.FC<{ support: ShellSupportConfig }> = ({
  support,
}) => {
  const label = support.label ?? "Support";
  const content = (
    <>
      <SupportIcon />
      <span>{label}</span>
    </>
  );
  if (support.external) {
    return (
      <a
        className={supportLinkStyles}
        href={support.href}
        target="_blank"
        rel="noreferrer"
        aria-label={label}
      >
        {content}
      </a>
    );
  }
  return (
    <Link className={supportLinkStyles} to={support.href} aria-label={label}>
      {content}
    </Link>
  );
};

/**
 * Header actions region — Support link, theme toggle, and the (inert)
 * notifications bell. Driven by shell branding (ShellBranding):
 *   - `support` (shown by default; set null to hide)
 *   - `showThemeToggle` / `showNotifications` toggles
 *   - `extraActions` appended after the built-ins
 *   - `renderActions` to replace the whole set
 *
 * Owns its theme wiring; drop into the HeaderBar `right` slot. User identity +
 * Sign out live in the sidebar profile/user menu. The bell is inert
 * (notifications deferred).
 */
export const HeaderActions: React.FC = () => {
  const { mode, setMode } = useTheme();
  const {
    support,
    showThemeToggle = true,
    showNotifications = true,
    extraActions,
    renderActions,
  } = useBranding();

  const toggleMode = () => setMode(mode === "dark" ? "light" : "dark");

  if (renderActions) {
    return <>{renderActions({ mode, toggleMode })}</>;
  }

  return (
    <>
      {support && <SupportLink support={support} />}
      {showThemeToggle && (
        <ThemeToggleButton mode={mode} onToggle={toggleMode} />
      )}
      {showNotifications && <NotificationBell unreadCount={0} />}
      {extraActions}
    </>
  );
};
