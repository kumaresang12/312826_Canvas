import React, { createContext, useContext, useCallback, useRef, useState, type ReactNode } from 'react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastOptions {
  /** Auto-dismiss after this many ms. 0 = sticky. Defaults to the provider's duration. */
  duration?: number;
}

export interface ToastApi {
  show: (type: ToastType, message: string, opts?: ToastOptions) => number;
  success: (message: string, opts?: ToastOptions) => number;
  error: (message: string, opts?: ToastOptions) => number;
  info: (message: string, opts?: ToastOptions) => number;
  warning: (message: string, opts?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const COLORS: Record<ToastType, string> = {
  success: 'var(--riai-success, #388e3c)',
  error: 'var(--riai-error, #d32f2f)',
  info: 'var(--riai-primary, #1976d2)',
  warning: 'var(--riai-warning, #f57c00)',
};
const ICONS: Record<ToastType, string> = { success: '✓', error: '✕', info: 'ℹ', warning: '!' };

/**
 * Provides the shell-wide toast stack. Wired automatically by CanvasProvider, so
 * any plugin or page can call useToast() — one consistent stack, no per-plugin
 * toast libraries.
 */
export const ToastProvider: React.FC<{ children: ReactNode; duration?: number }> = ({
  children,
  duration = 4000,
}) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.filter((x) => x.id !== id));
    const tm = timers.current.get(id);
    if (tm) {
      clearTimeout(tm);
      timers.current.delete(id);
    }
  }, []);

  const show = useCallback(
    (type: ToastType, message: string, opts?: ToastOptions) => {
      const id = ++idRef.current;
      setToasts((t) => [...t, { id, type, message }]);
      const d = opts?.duration ?? duration;
      if (d > 0) timers.current.set(id, setTimeout(() => dismiss(id), d));
      return id;
    },
    [dismiss, duration],
  );

  const api: ToastApi = {
    show,
    success: (m, o) => show('success', m, o),
    error: (m, o) => show('error', m, o),
    info: (m, o) => show('info', m, o),
    warning: (m, o) => show('warning', m, o),
    dismiss,
  };

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        style={{
          position: 'fixed',
          top: 16,
          right: 16,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          maxWidth: 360,
        }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              background: 'var(--riai-surface-elevated, #ffffff)',
              border: '1px solid var(--riai-divider, #e0e0e0)',
              borderLeft: `4px solid ${COLORS[t.type]}`,
              borderRadius: 8,
              padding: '10px 12px',
              boxShadow: '0 6px 20px rgba(0,0,0,0.12)',
              fontSize: 13,
              color: 'var(--riai-text-primary, #111827)',
              animation: 'canvas-toast-in 0.2s ease',
            }}
          >
            <span aria-hidden style={{ color: COLORS[t.type], fontWeight: 700 }}>{ICONS[t.type]}</span>
            <span style={{ flex: 1, lineHeight: 1.4 }}>{t.message}</span>
            <button
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss"
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--riai-text-secondary, #6b7280)',
                fontSize: 14,
                lineHeight: 1,
                padding: 0,
              }}
            >
              ✕
            </button>
          </div>
        ))}
        <style>
          {'@keyframes canvas-toast-in { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }'}
        </style>
      </div>
    </ToastContext.Provider>
  );
};

/** Show toasts from any plugin or page. Requires CanvasProvider (which wires ToastProvider). */
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within <ToastProvider> (Canvas wires this via CanvasProvider)');
  return ctx;
}
