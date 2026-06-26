import React from "react";
import { Bell01 } from "@untitledui/icons";
import { cx } from "../../utils/cx";

export interface NotificationBellProps {
  /** Unread count — drives the badge (0 hides it) */
  unreadCount?: number;
  onClick?: () => void;
  /** Inert by default — notifications are a deferred feature */
  disabled?: boolean;
  className?: string;
}

/**
 * Notifications bell with unread badge.
 *
 * TODO(notifications): wire to the real NotificationCenter — DEFERRED.
 * Notifications (Zustand store + realtime WebSocket) are intentionally out of
 * scope for now. This bell is inert: it renders the icon and an unread badge,
 * but does nothing on click unless an onClick is supplied.
 */
export const NotificationBell: React.FC<NotificationBellProps> = ({
  unreadCount = 0,
  onClick,
  disabled = true,
  className,
}) => (
  <button
    type="button"
    aria-label={
      unreadCount > 0 ? `${unreadCount} unread notifications` : "Notifications"
    }
    onClick={onClick}
    disabled={disabled}
    className={cx(
      "relative rounded-lg p-2 text-text-secondary transition-colors",
      "hover:bg-bg-secondary hover:text-text-primary",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
      "disabled:cursor-default disabled:opacity-50",
      className,
    )}
  >
    <Bell01 className="size-5" aria-hidden="true" />
    {unreadCount > 0 && (
      <span
        className={cx(
          "absolute -right-0.5 -top-0.5 flex items-center justify-center",
          "min-w-4 rounded-full bg-red-500 px-1 text-[10px] font-medium text-white",
        )}
        aria-hidden="true"
      >
        {unreadCount > 9 ? "9+" : unreadCount}
      </span>
    )}
  </button>
);
