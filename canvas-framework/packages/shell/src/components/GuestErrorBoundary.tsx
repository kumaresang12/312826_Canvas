import { Component, type ReactNode, type ErrorInfo } from 'react';

interface Props {
  pluginId: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary wrapping each plugin's route subtree.
 *
 * Without this, an uncaught render error inside any plugin white-screens
 * the entire app — sidebar, header, everything. With it, only the plugin's
 * page area shows an error; shell chrome continues to function normally.
 *
 * This is Tier 0 per the architecture spec — required before any real guest
 * plugin lands.
 */
export class GuestErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[GuestErrorBoundary] Plugin "${this.props.pluginId}" threw:`, error, info);
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24 }}>
          <h2
            style={{
              fontSize: 18,
              fontWeight: 600,
              marginBottom: 8,
              color: 'var(--riai-text-primary)',
            }}
          >
            Plugin error
          </h2>
          <p
            style={{
              fontSize: 14,
              color: 'var(--riai-text-secondary)',
              marginBottom: 16,
              lineHeight: 1.6,
            }}
          >
            The <strong>{this.props.pluginId}</strong> plugin encountered an
            unexpected error and could not render. The rest of the application
            is unaffected.
          </p>
          <button
            onClick={() => this.setState({ hasError: false, error: null })}
            style={{
              padding: '8px 16px',
              background: 'var(--riai-primary)',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
