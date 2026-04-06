import React, { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  BsCheck,
  BsExclamationTriangle,
  BsInfoCircle,
  BsX,
} from "react-icons/bs";

type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastProps {
  title: string;
  projectName?: string;
  message?: string;
  onClose: () => void;
  variant?: ToastVariant;
}

/** Layout aligned with shadcn/Radix toast: pill, border, primary-style icon chip, compact title. */
const variantStyles: Record<
  ToastVariant,
  { chip: string; icon: string; shell: string }
> = {
  success: {
    chip: "bg-primary",
    icon: "text-text-inverse",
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
    <BsCheck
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
}) => {
  const [visible, setVisible] = React.useState(true);
  const styles = variantStyles[variant];
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = useCallback(() => {
    setVisible(false);
    // Clear timeout if manually closed
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    try {
      onClose();
    } catch (err) {
      console.error(err);
    }
  }, [onClose]);

  // Auto-dismiss after 3 seconds (3000ms)
  useEffect(() => {
    timeoutRef.current = setTimeout(() => {
      handleClose();
    }, 3000);

    // Cleanup timeout on unmount
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [handleClose]);

  if (!visible) return null;

  const content = (
    <div
      role="status"
      className={`pointer-events-auto fixed bottom-6 left-6 z-[var(--z-toast)] toast-enter flex w-max min-h-[var(--size-toast-min-height)] min-w-[var(--size-toast-min-width)] max-w-[var(--size-toast-max-width)] items-center justify-between gap-[var(--size-toast-gap)] rounded-full border px-[var(--size-toast-padding-x)] py-[var(--size-toast-padding-y)] shadow-lg ${styles.shell}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-[var(--size-toast-gap)]">
        <div
          className={`flex h-[var(--size-toast-icon)] w-[var(--size-toast-icon)] shrink-0 items-center justify-center rounded-[var(--radius-toast-icon)] ${styles.chip}`}
        >
          <span className={styles.icon}>{variantIcon[variant]}</span>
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
