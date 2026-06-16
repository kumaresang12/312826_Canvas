import { Component, type ReactNode, type ErrorInfo } from 'react';
import { componentOverrideRegistry } from '../../overrides/services/ComponentOverrideRegistry';

export interface PluginErrorPageProps {
  pluginId: string;
  error: Error | null;
  onReset: () => void;
}

/**
 * Default plugin error page — shown inside the content area when a plugin throws.
 * The rest of the shell (sidebar, header) stays functional.
 * Overrideable via componentOverrideRegistry('PluginErrorPage').
 */
const DefaultPluginErrorPage: React.FC<PluginErrorPageProps> = ({ pluginId, onReset }) => (
  <div style={{ padding: 24 }}>
    <h2
      style={{
        fontSize: 18,
        fontWeight: 600,
        marginBottom: 8,
        color: 'var(--color-text-primary, #111827)',
      }}
    >
      Plugin error
    </h2>
    <p
      style={{
        fontSize: 14,
        color: 'var(--color-text-secondary, #6b7280)',
        marginBottom: 16,
        lineHeight: 1.6,
      }}
    >
      The <strong>{pluginId}</strong> plugin encountered an unexpected error and could not render.
      The rest of the application is unaffected.
    </p>
    <button
      onClick={onReset}
      style={{
        padding: '8px 16px',
        background: 'var(--color-primary, #1976d2)',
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

// Need React in scope for JSX in the class render method
import React from 'react';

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
 * Without this an uncaught render error inside any plugin white-screens the
 * entire app. With it, only that plugin's content area shows the error; shell
 * chrome continues to function normally.
 *
 * Lives in @riai/canvas-ui so the error UI is overrideable via:
 *   componentOverrideRegistry.register('PluginErrorPage', MyErrorPage, 'my-plugin')
 *
 * Shell re-exports this class unchanged.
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
      const Override = componentOverrideRegistry.resolve('PluginErrorPage') as React.ComponentType<PluginErrorPageProps> | null;
      const ErrorPage = Override ?? DefaultPluginErrorPage;
      return (
        <ErrorPage
          pluginId={this.props.pluginId}
          error={this.state.error}
          onReset={() => this.setState({ hasError: false, error: null })}
        />
      );
    }
    return this.props.children;
  }
}
