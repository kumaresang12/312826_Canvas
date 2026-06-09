import React, { Component, type ReactNode, type ErrorInfo, type ComponentType } from 'react';

export interface ErrorPageProps {
  error: Error;
  reset: () => void;
}

/**
 * Default full-screen error page for an uncaught app/shell error. Companion to the
 * 404 page — no white screens. Override via <AppRoutes errorPage={MyError} />.
 */
export const DefaultErrorPage: React.FC<ErrorPageProps> = ({ error, reset }) => (
  <div
    style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
      padding: 48,
      gap: 8,
      background: 'var(--riai-surface, #ffffff)',
    }}
  >
    <div style={{ fontSize: 48 }}>⚠️</div>
    <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--riai-text-primary, #111827)', margin: '8px 0 0' }}>
      Something went wrong
    </h1>
    <p style={{ fontSize: 14, color: 'var(--riai-text-secondary, #6b7280)', margin: '6px 0 0', maxWidth: 440 }}>
      An unexpected error occurred. Try again, or head back home.
    </p>

    {import.meta.env?.DEV && (
      <pre
        style={{
          marginTop: 16,
          maxWidth: 560,
          maxHeight: 160,
          overflow: 'auto',
          textAlign: 'left',
          fontSize: 12,
          background: 'var(--riai-surface-variant, #f3f4f6)',
          color: 'var(--riai-error, #d32f2f)',
          padding: '10px 12px',
          borderRadius: 8,
        }}
      >
        {error.message}
      </pre>
    )}

    <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
      <button
        onClick={reset}
        style={{
          padding: '10px 18px',
          borderRadius: 8,
          border: 'none',
          background: 'var(--riai-primary, #1976d2)',
          color: '#ffffff',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Try again
      </button>
      <button
        onClick={() => {
          window.location.href = '/';
        }}
        style={{
          padding: '10px 18px',
          borderRadius: 8,
          border: '1px solid var(--riai-divider, #e0e0e0)',
          background: 'transparent',
          color: 'var(--riai-text-primary, #111827)',
          fontSize: 14,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        Back to home
      </button>
    </div>
  </div>
);

interface Props {
  fallback: ComponentType<ErrorPageProps>;
  children: ReactNode;
}
interface State {
  error: Error | null;
}

/**
 * Top-level error boundary for the whole app. Catches render errors that escape
 * the per-plugin GuestErrorBoundary (e.g. in the layout, providers, or shell
 * routes) and shows the error page instead of a blank screen.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Canvas] Uncaught application error:', error, info);
  }

  reset = (): void => this.setState({ error: null });

  override render(): ReactNode {
    if (this.state.error) {
      const Fallback = this.props.fallback;
      return <Fallback error={this.state.error} reset={this.reset} />;
    }
    return this.props.children;
  }
}
