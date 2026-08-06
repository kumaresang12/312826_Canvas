import React, { Component, Suspense, lazy, useMemo, useState, useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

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
  const { t, i18n } = useTranslation('navigation');
  useEffect(() => {
    // Ensure runtime config exposes the current app locale for remotes
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const win = window as any;
    const locale = (i18n?.language ?? 'en') as string;
    win.__RIAI_CONFIG__ = { ...(win.__RIAI_CONFIG__ ?? {}), APP_LOCALE: locale };
    try {
      window.dispatchEvent(new CustomEvent('app:localeChanged', { detail: locale }));
    } catch (e) {
      // ignore if CustomEvent not supported
    }
  }, [i18n?.language]);
  const app = getMicroFrontendApp(appId);
  const tabTitle = t(app.tabTitleKey);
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
            {t('microFrontends?.loading', { title: tabTitle })}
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
