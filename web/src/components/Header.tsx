import React from "react";
import { BiBuoy } from "react-icons/bi";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import { useTheme } from "../contexts/ThemeProvider";
import LanguageSelector from "./LanguageSelector";
import { ROUTE_PATHS } from "../router/paths";
import { useCanvasSessionStore, clearCanvasTabPersistence } from "../stores/canvasSessionStore";
import { useNotificationStore } from "../stores/notificationStore";
import { useStepProgressStore } from "../stores/stepProgressStore";
import { useTabContentStore } from "../stores/useTabContentStore";
import { img } from "../utils/assets";
interface HeaderProps {
  isFixed?: boolean;
  className?: string;
  /** When false, logo is hidden (e.g. when sidebar is expanded and shows its own logo). */
  showLogo?: boolean;
  /** When false, right-side action icons (search, theme, notifications) are hidden (e.g. on login screen). */
  showRightActions?: boolean;
}

const Header: React.FC<HeaderProps> = ({
  isFixed = true,
  className,
  showLogo = true,
  showRightActions = true,
}) => {
  const { t } = useTranslation("navigation");
  const { mode, setMode } = useTheme();
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const togglePanel = useNotificationStore((s) => s.togglePanel);
  const location = useLocation();

  const handleToggleTheme = () => {
    setMode(mode === "dark" ? "light" : "dark");
  };

  const handleLogoClick = () => {
    const isOnPlayground = location.pathname === ROUTE_PATHS.PLAYGROUND;
    if (isOnPlayground) {
      useTabContentStore.getState().clearAll();
      useCanvasSessionStore.getState().clearSession();
      clearCanvasTabPersistence();
      useStepProgressStore.getState().resetProgress();
    }
  };

  const baseClassName = isFixed
    ? "fixed top-0 left-0 right-0 z-50 w-full bg-transparent"
    : "app-header w-full bg-transparent";
  const mergedClassName = [baseClassName, className].filter(Boolean).join(" ");

  const containerClassName = isFixed
    ? "flex items-center justify-between h-[var(--size-header-height)] px-spacing-xl w-full"
    : "flex items-center justify-between h-[var(--size-header-height)] w-full";
  const actionButtonClassName =
    "h-[var(--size-header-action-button)] w-[var(--size-header-action-button)] text-[var(--color-icon-default)] hover:text-accent-teal rounded-full flex items-center justify-center transition-colors duration-200";

  return (
    <nav className={mergedClassName} aria-label={t("header?.primaryNavAria")}>
      <div className={containerClassName}>
        {showLogo ? (
          <Link
            to={ROUTE_PATHS.HOME}
            className="flex items-center"
            onClick={handleLogoClick}
          >
            <img
              src={
                mode === "dark"
                  ? img("re-ai-full-logo-dark.svg")
                  : img("re-ai-full-logo.svg")
              }
              alt="REINVENTION.AI"
              className="h-[var(--size-header-logo)] w-auto"
            />
          </Link>
        ) : (
          <div className="flex-1" aria-hidden />
        )}

        {showRightActions && (
          <div className="flex items-center gap-[var(--spacing-md)]">
            <LanguageSelector />
            <Link
              to={`${ROUTE_PATHS.HOME}${ROUTE_PATHS.SUPPORT}`}
              className="inline-flex h-[var(--size-header-action-button)] items-center gap-[var(--spacing-xs)] text-[var(--color-text-secondary)] hover:text-accent-teal transition-colors duration-200 text-[length:var(--font-size-body-sm)] font-medium leading-none"
              aria-label={t("header?.supportAria")}
            >
              <BiBuoy className="w-4 h-4" aria-hidden="true" />
              <span>{t("header?.support")}</span>
            </Link>
            {/* <button type="button" aria-label="Search" className={actionButtonClassName}>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="svg-icon"
                width={20}
                height={20}
                aria-hidden="true"
              >
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                />
                <path
                  d="M20 20L16.65 16.65"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                  strokeLinecap="round"
                />
              </svg>
            </button> */}
            <button
              type="button"
              aria-label={t("header?.toggleDarkMode")}
              aria-pressed={mode === "dark"}
              className={actionButtonClassName}
              onClick={handleToggleTheme}
            >
              <img
                src={mode === "dark" ? img("sun.svg") : img("moon.svg")}
                alt=""
                aria-hidden="true"
                className="svg-icon"
                width={20}
                height={20}
              />
            </button>
            <button
              type="button"
              aria-label={t("header?.notifications")}
              className={`${actionButtonClassName} relative`}
              onClick={togglePanel}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="svg-icon"
                width={20}
                height={20}
                aria-hidden="true"
              >
                <path
                  d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M13.73 21a2 2 0 0 1-3.46 0"
                  stroke="currentColor"
                  strokeWidth="var(--size-header-icon-stroke)"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {unreadCount > 0 && (
                <span
                  className="absolute top-0 right-0 w-2 h-2 rounded-full bg-[var(--color-success)]"
                  aria-label={t("header?.unreadNotifications", { count: unreadCount })}
                />
              )}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Header;
