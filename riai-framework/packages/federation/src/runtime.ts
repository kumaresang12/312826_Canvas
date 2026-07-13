import { init, loadRemote } from '@module-federation/runtime';
import React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactJsxRuntime from 'react/jsx-runtime';
import type { ComponentType } from 'react';

// Minimal shape of what a Canvas remote entry exposes via './plugin'.
// Intentionally local — federation should not depend on shell-contracts.
type RemotePluginEntry = {
  default?: {
    routeManifest?: {
      routes?: Array<{ component?: ComponentType }>;
    };
  };
};

const initializedRemotes = new Set<string>();

/**
 * Load a Canvas plugin from a Module Federation v2 remote.
 *
 * Handles init(), ESM entry loading, and shared React singletons in one call.
 * The remote must expose './plugin' returning a PluginModule default export.
 *
 * @example
 * const Component = await loadPlugin('my-plugin', 'http://localhost:5174/remoteEntry.js');
 */
export async function loadPlugin(remoteId: string, entryUrl: string): Promise<ComponentType> {
  if (!initializedRemotes.has(remoteId)) {
    init({
      name: 'canvas-host',
      // 'module' uses dynamic import() rather than <script> tag — required for
      // ESM remote entries produced by @module-federation/vite.
      remotes: [{ name: remoteId, entry: entryUrl, type: 'module' }],
      // Provide the host's React instances so remotes share the same singleton.
      shared: {
        react: {
          version: React.version,
          lib: () => React,
          shareConfig: { singleton: true, requiredVersion: `^${React.version.split('.')[0]}.0.0` },
        },
        'react-dom': {
          version: React.version,
          lib: () => ReactDOM,
          shareConfig: { singleton: true, requiredVersion: `^${React.version.split('.')[0]}.0.0` },
        },
        'react/jsx-runtime': {
          version: React.version,
          lib: () => ReactJsxRuntime,
          shareConfig: { singleton: true, requiredVersion: `^${React.version.split('.')[0]}.0.0` },
        },
      },
    });
    initializedRemotes.add(remoteId);
  }

  const mod = await loadRemote<RemotePluginEntry>(`${remoteId}/plugin`);
  const component = mod?.default?.routeManifest?.routes?.[0]?.component;
  if (!component) throw new Error(`${remoteId}: no component found in plugin manifest`);
  return component as ComponentType;
}
