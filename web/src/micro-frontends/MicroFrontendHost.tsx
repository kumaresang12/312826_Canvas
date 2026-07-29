import React, { Component, Suspense, lazy, useMemo, useState, type ReactNode } from 'react';

import {
  MICRO_FRONTEND_LOADERS,
  getMicroFrontendApp,
} from './registry';
import type { MicroFrontendId } from './registry';

type MicroFrontendHostProps = {
  appId: MicroFrontendId;
};

class RemoteErrorBoundary extends Component<
  {
    children: ReactNode;
    title: string;
    remoteEntryUrl: string;
    packagePath: string;
    onRetry: () => void;
  },
  { hasError: boolean; message?: string }
> {
  state: { hasError: boolean; message?: string } = { hasError: false };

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
          <p className="mt-3 text-[13px]">
            Start the remote preview:{' '}
            <code className="rounded bg-bg-muted px-1 py-0.5">
              cd {this.props.packagePath} &amp;&amp; npm install &amp;&amp; npm run serve:remote
            </code>
          </p>
          <p className="mt-2 break-all text-[12px] text-text-disabled">
            Expected remoteEntry: {this.props.remoteEntryUrl}
          </p>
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
  const app = getMicroFrontendApp(appId);
  const [retryKey, setRetryKey] = useState(0);

  const RemoteComponent = useMemo(() => lazy(MICRO_FRONTEND_LOADERS[appId]), [appId, retryKey]);

  return (
    <RemoteErrorBoundary
      title={app.tabTitle}
      remoteEntryUrl={app.remoteEntry}
      packagePath={app.packagePath}
      onRetry={() => setRetryKey((k) => k + 1)}
      key={retryKey}
    >
      {/* Fill the Canvas tab viewport so remotes can scroll inside (not clip against overflow-hidden parents).
          data-canvas-remote must match the MF plugin id — mkp-ui CSS is prefix-wrapped to
          [data-canvas-remote="neump"]; without this attribute footer/layout styles never apply. */}
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">
              Loading {app.tabTitle}…
            </div>
          }
        >
          {/* Style isolation: remote CSS is prefix-wrapped to
              [data-canvas-remote="<remoteId>"]. Keep a real box (not display:contents)
              so the Marketplace height/scroll chain still works inside Canvas. */}
          <div
            className="h-full min-h-0 w-full overflow-hidden"
            data-canvas-remote={app.remoteId}
          >
            <RemoteComponent />
          </div>
        </Suspense>
      </div>
    </RemoteErrorBoundary>
  );
}

/** Standalone route wrapper (replaces a separate pages/ file). */
export function EnterpriseMemoryAdminPage() {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="enterprise-memory-admin" />
    </div>
  );
}

export function ControlPlanePage() {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="controlplane-superadmin" />
    </div>
  );
}

export function MarketplaceUiPage() {
  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="marketplace-ui" />
    </div>
  );
}
