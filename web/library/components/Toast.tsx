import { Typography } from '@reinvention-ai/canvas-core';
import React, { useCallback, useEffect, useRef } from 'react';
import { BsCheck, BsExclamationTriangle, BsInfoCircle, BsX, BsXCircle } from 'react-icons/bs';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastProps {
  title: string;
  projectName?: string;
  message?: string;
  onClose: () => void;
  variant?: ToastVariant;
}

const variantStyles: Record<ToastVariant, { ring: string; icon: string; bg: string }> = {
  success: { ring: 'border-success', icon: 'text-success-text', bg: 'bg-success-light' },
  error: { ring: 'border-danger', icon: 'text-danger-text', bg: 'bg-danger-light' },
  warning: { ring: 'border-warning', icon: 'text-warning-text', bg: 'bg-warning-light' },
  info: { ring: 'border-info', icon: 'text-info-text', bg: 'bg-info-light' },
};

const variantIcon: Record<ToastVariant, React.ReactNode> = {
  success: <BsCheck className="text-sm" />,
  error: <BsXCircle className="text-sm" />,
  warning: <BsExclamationTriangle className="text-sm" />,
  info: <BsInfoCircle className="text-sm" />,
};

const Toast: React.FC<ToastProps> = ({
  title,
  projectName,
  message,
  onClose,
  variant = 'success',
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

  return (
    <div className="fixed bottom-6 left-6 z-50 w-[536px] min-h-16 bg-white rounded-lg shadow-lg flex items-center justify-between px-4 py-3">
      <div className="flex items-center gap-3">
        <div
          className={`w-8 h-8 ${styles.bg} rounded-lg flex items-center justify-center flex-shrink-0`}
        >
          <div
            className={`w-5 h-5 rounded-full border-2 ${styles.ring} flex items-center justify-center`}
          >
            <span className={styles.icon}>{variantIcon[variant]}</span>
          </div>
        </div>

        <div className="flex flex-col">
          <Typography variant="body-lg">{title}</Typography>
          {projectName && <Typography variant="body-sm">Project name: {projectName}</Typography>}
          {message && <Typography variant="body-sm">{message}</Typography>}
        </div>
      </div>
      <button
        onClick={handleClose}
        className="w-5 h-5 flex items-center justify-center text-text-caption hover:text-text-secondary transition-colors cursor-pointer"
        aria-label="Close notification"
      >
        <BsX className="text-lg" />
      </button>
    </div>
  );
};

export default Toast;
