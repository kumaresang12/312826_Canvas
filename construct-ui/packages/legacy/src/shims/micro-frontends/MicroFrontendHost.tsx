/**
 * construct-ui shim for web/src/micro-frontends/MicroFrontendHost.tsx
 *
 * Legacy `web` loaded EM via MF v1: import('canvasEmWeb/EnterpriseMemoryAdminApp').
 * construct-ui loads remotes via VITE_CANVAS_PLUGINS into the shell plugin
 * registry instead. This shim renders that registered plugin's embed component
 * in the same places as before — Dashboard gallery tabs, Canvas doc tabs, and
 * standalone routes — using usePlugins() + legacy id mapping.
 *
 * See vite.config.ts (legacy-micro-frontend-shim) and packages/legacy/src/remotePlugins.ts.
 */
import React, { Component, Suspense, type ReactNode } from 'react';
import { usePlugins } from '@riai/canvas-contracts';
import {
  getPluginEmbedComponent,
  LEGACY_MICRO_FRONTEND_PLUGIN_IDS,
  type LegacyMicroFrontendId,
} from '../../remotePlugins';
import { getMicroFrontendApp } from '@/micro-frontends/registry';

type MicroFrontendHostProps = {
  appId: LegacyMicroFrontendId;
};

class RemoteErrorBoundary extends Component<
  { children: ReactNode; title: string; onRetry: () => void },
  { hasError: boolean; message?: string }
> {
  state = { hasError: false, message: undefined as string | undefined };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-bg-default p-6">
        <div className="max-w-md rounded-lg border border-border-light bg-bg-white p-6 text-[14px] text-text-secondary">
          <p className="font-medium text-text-primary">Unable to load {this.props.title}</p>
          <p className="mt-2">{this.state.message}</p>
          <button
            type="button"
            onClick={this.props.onRetry}
            className="mt-4 rounded-md bg-brand-teal px-3 py-1.5 text-[13px] font-medium text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }
}

export function MicroFrontendHost({ appId }: MicroFrontendHostProps) {
  const plugins = usePlugins();
  const app = getMicroFrontendApp(appId);
  const pluginId = LEGACY_MICRO_FRONTEND_PLUGIN_IDS[appId];
  const loaded = plugins.find((p) => p.config.id === pluginId);
  const Component = getPluginEmbedComponent(plugins, pluginId);
  const [retryKey, setRetryKey] = React.useState(0);

  if (!loaded) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-bg-default p-6">
        <div className="max-w-md rounded-lg border border-border-light bg-bg-white p-6 text-[14px] text-text-secondary">
          <p className="font-medium text-text-primary">Unable to load {app.tabTitle}</p>
          <p className="mt-2">
            Remote plugin <code className="rounded bg-bg-muted px-1">{pluginId}</code> is not
            registered. Add it to <code className="rounded bg-bg-muted px-1">VITE_CANVAS_PLUGINS</code>{' '}
            in construct-ui.
          </p>
        </div>
      </div>
    );
  }

  if (!loaded.isLoaded && !loaded.error) {
    return (
      <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">
        Loading {app.tabTitle}…
      </div>
    );
  }

  if (loaded.error || !Component) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-bg-default p-6">
        <div className="max-w-md rounded-lg border border-border-light bg-bg-white p-6 text-[14px] text-text-secondary">
          <p className="font-medium text-text-primary">Unable to load {app.tabTitle}</p>
          <p className="mt-2">{loaded.error ?? 'Plugin module has no embed component.'}</p>
          <p className="mt-3 text-[13px]">
            Start the remote preview:{' '}
            <code className="rounded bg-bg-muted px-1 py-0.5">
              cd {app.dev.packagePath} &amp;&amp; npm run serve:remote
            </code>
          </p>
        </div>
      </div>
    );
  }

  return (
    <RemoteErrorBoundary
      key={retryKey}
      title={app.tabTitle}
      onRetry={() => setRetryKey((k) => k + 1)}
    >
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">
            Loading {app.tabTitle}…
          </div>
        }
      >
        <Component />
      </Suspense>
    </RemoteErrorBoundary>
  );
}

/** Standalone route wrapper (same export surface as web/src/micro-frontends/MicroFrontendHost). */
export function EnterpriseMemoryAdminPage() {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="enterprise-memory-admin" />
    </div>
  );
}

export function AmsDashboardPage() {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="ams-dashboard" />
    </div>
  );
}
