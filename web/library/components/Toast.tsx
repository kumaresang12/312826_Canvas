import React, { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  BsCheckCircleFill,
  BsExclamationTriangle,
  BsInfoCircle,
  BsX,
} from "react-icons/bs";

type ToastVariant = "success" | "error" | "warning" | "info";

type ToastPosition =
  | "top-right"
  | "top-left"
  | "bottom-right"
  | "bottom-left";

interface ToastProps {
  title: string;
  projectName?: string;
  message?: string;
  onClose: () => void;
  variant?: ToastVariant;
  position?: ToastPosition;
}

/** Layout aligned with shadcn/Radix toast: pill, border, primary-style icon chip, compact title. */
const variantStyles: Record<
  ToastVariant,
  { chip: string; icon: string; shell: string }
> = {
  success: {
    chip: "bg-[#22c55e]",
    icon: "text-white",
    shell: "border-border-default bg-bg-white text-text-primary",
  },
  error: {
    chip: "bg-danger",
    icon: "text-text-inverse",
    shell: "border-border-default bg-bg-white text-text-primary",
  },
  warning: {
    chip: "bg-warning",
    icon: "text-text-inverse",
    shell: "border-border-default bg-bg-white text-text-primary",
  },
  info: {
    chip: "bg-info",
    icon: "text-text-inverse",
    shell: "border-border-default bg-bg-white text-text-primary",
  },
};

const variantIcon: Record<ToastVariant, React.ReactNode> = {
  success: (
    <BsCheckCircleFill
      className="h-[var(--size-toast-icon-inner)] w-[var(--size-toast-icon-inner)]"
      aria-hidden
    />
  ),
  error: (
    <BsX
      className="h-[var(--size-toast-icon-inner)] w-[var(--size-toast-icon-inner)]"
      aria-hidden
    />
  ),
  warning: (
    <BsExclamationTriangle
      className="h-[var(--size-toast-icon-inner)] w-[var(--size-toast-icon-inner)]"
      aria-hidden
    />
  ),
  info: (
    <BsInfoCircle
      className="h-[var(--size-toast-icon-inner)] w-[var(--size-toast-icon-inner)]"
      aria-hidden
    />
  ),
};

const Toast: React.FC<ToastProps> = ({
  title,
  projectName,
  message,
  onClose,
  variant = "success",
  position = "top-right",
}) => {
  const AUTO_DISMISS_MS = 3000;
  const [visible, setVisible] = React.useState(true);
  const styles = variantStyles[variant];
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remainingMsRef = useRef<number>(AUTO_DISMISS_MS);
  const timerStartedAtRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    timerStartedAtRef.current = null;
  }, []);

  const startTimer = useCallback((durationMs: number) => {
    clearTimer();

    const safeDuration = Math.max(0, durationMs);
    remainingMsRef.current = safeDuration;
    timerStartedAtRef.current = Date.now();

    timeoutRef.current = setTimeout(() => {
      setVisible(false);
      onClose();
    }, safeDuration);
  }, [clearTimer, onClose]);

  const handleClose = useCallback(() => {
    setVisible(false);
    clearTimer();
    try {
      onClose();
    } catch (err) {
      console.error(err);
    }
  }, [clearTimer, onClose]);

  const handleMouseEnter = useCallback(() => {
    if (timerStartedAtRef.current === null) {
      return;
    }

    const elapsedMs = Date.now() - timerStartedAtRef.current;
    remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsedMs);
    clearTimer();
  }, [clearTimer]);

  const handleMouseLeave = useCallback(() => {
    if (remainingMsRef.current <= 0) {
      handleClose();
      return;
    }

    startTimer(remainingMsRef.current);
  }, [handleClose, startTimer]);

  // Auto-dismiss after AUTO_DISMISS_MS. Run only on mount — startTimer/clearTimer
  // must NOT be deps here because startTimer depends on onClose, which is often
  // an inline arrow that recreates on every parent render. Including it would
  // reset the timer on every re-render and prevent the toast from ever closing.
  useEffect(() => {
    startTimer(AUTO_DISMISS_MS);
    return () => {
      clearTimer();
    };
  }, []);

  if (!visible) return null;

  const positionClass: Record<ToastPosition, string> = {
    "top-right": "top-6 right-6",
    "top-left": "top-6 left-6",
    "bottom-right": "bottom-6 right-6",
    "bottom-left": "bottom-6 left-6",
  };

  const content = (
    <div
      role="status"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`pointer-events-auto fixed ${positionClass[position]} z-[var(--z-toast)] toast-enter flex w-max min-h-[var(--size-toast-min-height)] min-w-[var(--size-toast-min-width)] max-w-[var(--size-toast-max-width)] items-center justify-between gap-[var(--size-toast-gap)] rounded-[4px] border px-[var(--size-toast-padding-x)] py-[var(--size-toast-padding-y)] shadow-lg ${styles.shell}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-[var(--size-toast-gap)]">
        <div
          className={`flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-[4px] ${styles.chip}`}
        >
          <span className={`${styles.icon} text-[14px]`}>{variantIcon[variant]}</span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-notification-title font-medium text-text-primary">
            {title}
          </p>
          {projectName && (
            <p className="text-notification-body text-text-secondary opacity-90">
              Project name: {projectName}
            </p>
          )}
          {message && (
            <p className="text-notification-body text-text-secondary opacity-90 [line-height:var(--font-notification-description-line-height)]">
              {message}
            </p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={handleClose}
        className="shrink-0 rounded-full p-1 text-text-primary transition-opacity hover:opacity-70 cursor-pointer"
        aria-label="Close notification"
      >
        <BsX
          className="h-[var(--size-toast-close-icon)] w-[var(--size-toast-close-icon)]"
          aria-hidden
        />
      </button>
    </div>
  );

  if (typeof document === "undefined") {
    return content;
  }

  return createPortal(content, document.body);
};

export default Toast;
