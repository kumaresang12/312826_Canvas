import React, { Component, type ReactNode, type ErrorInfo, type ComponentType } from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

export interface ErrorPageProps {
  error: Error;
  reset: () => void;
}

/**
 * Default full-screen error page shown when an uncaught app/shell error escapes
 * all plugin boundaries. Overrideable via componentOverrideRegistry('ErrorPage')
 * so a host app or plugin can supply its own design.
 */
export const DefaultErrorPage: React.FC<ErrorPageProps> = (props) => {
  const Override = componentOverrideRegistry.resolve('ErrorPage') as React.ComponentType<ErrorPageProps> | null;
  if (Override) return <Override {...props} />;

  const { error, reset } = props;
  return (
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
        background: 'var(--color-bg-default, #ffffff)',
      }}
    >
      <div style={{ fontSize: 48 }}>⚠️</div>
      <h1
        style={{
          fontSize: 22,
          fontWeight: 700,
          color: 'var(--color-text-primary, #111827)',
          margin: '8px 0 0',
        }}
      >
        Something went wrong
      </h1>
      <p
        style={{
          fontSize: 14,
          color: 'var(--color-text-secondary, #6b7280)',
          margin: '6px 0 0',
          maxWidth: 440,
        }}
      >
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
            background: 'var(--color-bg-muted, #f3f4f6)',
            color: 'var(--color-error, #d32f2f)',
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
            background: 'var(--color-primary, #1976d2)',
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
            border: '1px solid var(--color-border-default, #e0e0e0)',
            background: 'transparent',
            color: 'var(--color-text-primary, #111827)',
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
};

interface Props {
  fallback: ComponentType<ErrorPageProps>;
  children: ReactNode;
}
interface State {
  error: Error | null;
}

/**
 * Top-level error boundary for the whole app. Catches render errors that escape
 * every plugin's own GuestErrorBoundary (e.g. errors in the layout, providers,
 * or shell routes) and shows the fallback error page rather than a blank screen.
 *
 * Lives in @riai/canvas-ui so host apps and plugins can reference the same class
 * without importing from @riai/canvas-shell. Shell re-exports it unchanged.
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
