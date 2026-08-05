import React, { Component, Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  MICRO_FRONTEND_LOADERS,
  getMicroFrontendApp,
} from './registry';
import type { MicroFrontendId } from './registry';
import { ROUTE_PATHS } from '../router/paths';

/** Mirrors thr-ta-ui's DashboardLayout.tsx TA_BACK_TO_SHELL_EVENT constant. */
const TA_BACK_TO_SHELL_EVENT = 'talent-acquisition:back-to-shell';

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
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">
            Loading {app.tabTitle}…
          </div>
        }
      >
        <RemoteComponent />
      </Suspense>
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

/** Standalone route (separate from the Playground tab) — see registry.ts 'talent-acquisition'.
 *  Listens for TA_BACK_TO_SHELL_EVENT (dispatched by TA's own "Back to Reinvention" link)
 *  and navigates the host back to home — unmounting this page restores the shell sidenav. */
export function TalentAcquisitionPage() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleBackToShell = () => navigate(ROUTE_PATHS.HOME);
    window.addEventListener(TA_BACK_TO_SHELL_EVENT, handleBackToShell);
    return () => window.removeEventListener(TA_BACK_TO_SHELL_EVENT, handleBackToShell);
  }, [navigate]);

  return (
    <div className="h-full min-h-0 w-full overflow-hidden bg-bg-default">
      <MicroFrontendHost appId="talent-acquisition" />
    </div>
  );
}
