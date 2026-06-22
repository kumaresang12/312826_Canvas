/**
 * construct-ui shim for web/src/micro-frontends/MicroFrontendHost.tsx
 *
 * Legacy `web` loaded EM via MF v1: import('canvasEmWeb/EnterpriseMemoryAdminApp').
 * construct-ui loads EM as a Phase 2 remote (VITE_CANVAS_PLUGINS) into the shell
 * plugin registry instead. This shim renders that registered plugin's embed
 * component in the same places as before — Dashboard gallery tabs, Canvas doc
 * tabs, and /home/enterprise-memory-admin — using @riai/contracts + usePlugins().
 *
 * See vite.config.ts (legacy-micro-frontend-shim) and packages/contracts/remotePlugins.ts.
 */
import React, { Suspense } from 'react';
import {
  getPluginEmbedComponent,
  LEGACY_MICRO_FRONTEND_PLUGIN_IDS,
  usePlugins,
  type LegacyMicroFrontendId,
} from '@riai/contracts';
import { getMicroFrontendApp } from '@/micro-frontends/registry';

type MicroFrontendHostProps = {
  appId: LegacyMicroFrontendId;
};

export function MicroFrontendHost({ appId }: MicroFrontendHostProps) {
  const plugins = usePlugins();
  const app = getMicroFrontendApp(appId);
  const pluginId = LEGACY_MICRO_FRONTEND_PLUGIN_IDS[appId];
  const loaded = plugins.find((p) => p.config.id === pluginId);
  const Component = getPluginEmbedComponent(plugins, pluginId);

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
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">
          Loading {app.tabTitle}…
        </div>
      }
    >
      <Component />
    </Suspense>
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
