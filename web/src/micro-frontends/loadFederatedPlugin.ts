/**
 * Host-side Module Federation loader for MF v2 remotes (@module-federation/vite).
 *
 * Extends @riai/canvas-federation's loadPlugin by also sharing
 * `@riai/canvas-contracts` as a singleton. Without this, remotes that call
 * useAuth() get a second AuthContext and throw:
 *   "useAuth must be called inside <AuthProvider>"
 */
import { init, loadRemote, registerRemotes } from '@module-federation/runtime';
import type { ComponentType } from 'react';
import React from 'react';
import * as ReactDOM from 'react-dom';
import * as ReactJsxRuntime from 'react/jsx-runtime';
import * as CanvasContracts from '@riai/canvas-contracts';

const CANVAS_CONTRACTS_VERSION = '0.0.2-alpha.1';
const reactMajor = React.version.split('.')[0] ?? '18';

let hostInitialized = false;
const registeredRemotes = new Set<string>();

function reactShare(lib: () => unknown) {
  return {
    version: React.version,
    lib,
    shareConfig: {
      singleton: true,
      requiredVersion: `^${reactMajor}.0.0`,
    },
  };
}

function ensureHostInit() {
  if (hostInitialized) return;

  init({
    name: 'canvas-host',
    remotes: [],
    shared: {
      react: reactShare(() => React),
      'react-dom': reactShare(() => ReactDOM),
      'react/jsx-runtime': reactShare(() => ReactJsxRuntime),
      '@riai/canvas-contracts': {
        version: CANVAS_CONTRACTS_VERSION,
        lib: () => CanvasContracts,
        shareConfig: {
          singleton: true,
          requiredVersion: CANVAS_CONTRACTS_VERSION,
          eager: true,
        },
      },
    },
  });

  hostInitialized = true;
}

export async function loadFederatedPlugin(
  remoteId: string,
  entryUrl: string,
): Promise<ComponentType> {
  ensureHostInit();

  if (!registeredRemotes.has(remoteId)) {
    registerRemotes([{ name: remoteId, entry: entryUrl, type: 'module' }]);
    registeredRemotes.add(remoteId);
  }

  const mod = (await loadRemote(`${remoteId}/plugin`)) as {
    default?: {
      routeManifest?: {
        routes?: Array<{ component?: ComponentType }>;
      };
    };
  };

  const component = mod?.default?.routeManifest?.routes?.[0]?.component;
  if (!component) {
    throw new Error(`${remoteId}: no component found in plugin manifest`);
  }
  return component;
}
