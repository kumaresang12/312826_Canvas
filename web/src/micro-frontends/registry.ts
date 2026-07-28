import { loadPlugin } from '@riai/canvas-federation/runtime';
import React, { type ComponentType } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';

import type { DashboardGalleryItem } from '../components/dashboard/DashboardGallery';

export type MicroFrontendId = 'enterprise-memory-admin' | 'talent-acquisition' | 'controlplane-superadmin';

export type MicroFrontendOpenEvent = `open-${MicroFrontendId}`;

export type MicroFrontendAppConfig = {
  id: MicroFrontendId;
  /** Module Federation v2 remote name — matches the `name` in createPluginConfig(). */
  remoteId: string;
  /** Federation alias used in vite.config.ts remotes map and optimizeDeps.exclude. */
  remoteName: string;
  /** Entry URL for the remote — VITE_*_REMOTE_URL is baked at build time; falls back to same-origin path resolved at runtime. */
  remoteEntry: string;
  /** Path from `web/` to the cloned remote package (for error messages). */
  packagePath: string;
  tabTitle: string;
  openEvent: MicroFrontendOpenEvent;
  route?: string;
  /** Dev-server proxy configuration — drives buildMicroFrontendDevProxy() and buildFederationRemotes() in vite.config.ts. */
  dev: {
    /** Vite proxy path prefix, e.g. '/__em_remote'. No trailing slash. */
    proxyPath: string;
    /** Path appended to proxyPath to form the remote entry URL, e.g. '/remoteEntry.js'. */
    remoteEntryPath: string;
    /** Local dev server the proxy forwards to, e.g. 'http://localhost:5174'. */
    previewOrigin: string;
  };
  gallery?: {
    title: string;
    thumbnailKind: DashboardGalleryItem['thumbnailKind'];
    group: DashboardGalleryItem['group'];
    projectLabel?: string;
    ownerName?: string;
    ownerInitials?: string;
    updatedAtLabel?: string;
  };
};

/** Register child apps here. Keep remote entry paths in sync with each remote's vite.config.ts. */
export const MICRO_FRONTEND_APPS: MicroFrontendAppConfig[] = [
  {
    id: 'enterprise-memory-admin',
    remoteId: 'enterprise-memory-admin',
    remoteName: 'canvasEmWeb',
    // VITE_EM_REMOTE_URL overrides the default same-origin path for non-standard deployments.
    remoteEntry:
      (import.meta.env.VITE_EM_REMOTE_URL as string | undefined)?.trim() ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-em-web/remoteEntry.js`,
    packagePath: '../../312826_canvas-enterprise-memory/web',
    tabTitle: 'Enterprise Memory Admin',
    openEvent: 'open-enterprise-memory-admin',
    route: '/home/enterprise-memory-admin',
    dev: {
      proxyPath: '/__em_remote',
      remoteEntryPath: '/remoteEntry.js',
      previewOrigin: 'http://localhost:5174',
    },
    gallery: {
      title: 'Enterprise Memory Admin',
      thumbnailKind: 'enterprise-memory-admin',
      group: 'recent',
    },
  },
  {
    id: 'talent-acquisition',
    remoteId: 'talent-acquisition',
    remoteName: 'talent-acquisition',
    // VITE_TA_REMOTE_URL overrides the default same-origin path for non-standard deployments.
    remoteEntry:
      (import.meta.env.VITE_TA_REMOTE_URL as string | undefined)?.trim() ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-ta-web/remoteEntry.js`,
    packagePath: '../../312826_talent-acquisition/thr-ta-ui',
    tabTitle: 'Talent Acquisition',
    openEvent: 'open-talent-acquisition',
    route: '/home/talent-acquisition',
    dev: {
      proxyPath: '/riai/canvas-ta-web/',
      remoteEntryPath: 'assets/remoteEntry.js',
      previewOrigin: 'http://localhost:5173',
    },
    gallery: {
      title: 'Talent Acquisition',
      thumbnailKind: 'talent-acquisition',
      group: 'recent',
    },
  },
  {
    id: 'controlplane-superadmin',
    remoteId: 'controlplane-superadmin',
    remoteName: 'cpSuperadmin',
    remoteEntry:
      (import.meta.env.VITE_CP_REMOTE_URL as string | undefined)?.trim() ||
      'https://dev01.riai-le.accenture.com/riai/cp-superadmin-web/remoteEntry.js',
    packagePath: '../../312826_controlplane-superadmin/web',
    tabTitle: 'Control Plane',
    openEvent: 'open-controlplane-superadmin',
    route: '/home/control-plane',
    dev: {
      proxyPath: '/__cp_remote',
      remoteEntryPath: '/remoteEntry.js',
      previewOrigin: 'http://localhost:5175',
    },
  },
];

const appsById = new Map(MICRO_FRONTEND_APPS.map((app) => [app.id, app]));
const appsByOpenEvent = new Map(MICRO_FRONTEND_APPS.map((app) => [app.openEvent, app]));

export function getMicroFrontendApp(id: MicroFrontendId): MicroFrontendAppConfig {
  const app = appsById.get(id);
  if (!app) throw new Error(`Unknown micro-frontend: ${id}`);
  return app;
}

export function getMicroFrontendByOpenEvent(openEvent: string): MicroFrontendAppConfig | undefined {
  return appsByOpenEvent.get(openEvent as MicroFrontendOpenEvent);
}

export function getMicroFrontendGalleryItems(): DashboardGalleryItem[] {
  return MICRO_FRONTEND_APPS.filter((app) => app.gallery).map((app) => ({
    id: app.id,
    title: app.gallery!.title,
    route: app.route ?? `/home/${app.id}`,
    openEvent: app.openEvent,
    group: app.gallery!.group,
    thumbnailKind: app.gallery!.thumbnailKind,
    projectLabel: app.gallery!.projectLabel,
    ownerName: app.gallery!.ownerName,
    ownerInitials: app.gallery!.ownerInitials,
    updatedAtLabel: app.gallery!.updatedAtLabel,
  }));
}

type MicroFrontendLoader = () => Promise<{ default: ComponentType }>;

export const MICRO_FRONTEND_LOADERS: Record<MicroFrontendId, MicroFrontendLoader> = {
  'enterprise-memory-admin': async () => {
    const app = getMicroFrontendApp('enterprise-memory-admin');
    const component = await loadPlugin(app.remoteId, app.remoteEntry);
    return { default: component };
  },
  'talent-acquisition': async () => {
    const app = getMicroFrontendApp('talent-acquisition');
    const component = await loadPlugin(app.remoteId, app.remoteEntry);
    return { default: component };
  },
  'controlplane-superadmin': async () => {
    const app = getMicroFrontendApp('controlplane-superadmin');
    const RemoteLazy = await loadPlugin(app.remoteId, app.remoteEntry) as React.ComponentType;
    // loadPlugin extracts routes[0].component which is already React.lazy() in the CP plugin.
    // MicroFrontendHost wraps our loader in lazy() itself — returning RemoteLazy directly
    // causes double-lazy. Wrap in a plain function component so only one lazy() layer exists.
    return { default: () => React.createElement(RemoteLazy) };
  },
};

export function registerMicroFrontendTabListeners<T extends { id: string; title: string; microFrontendId?: MicroFrontendId }>({
  docTabsRef,
  setDocTabs,
  setActiveDocTabId,
}: {
  docTabsRef: MutableRefObject<T[]>;
  setDocTabs: Dispatch<SetStateAction<T[]>>;
  setActiveDocTabId: Dispatch<SetStateAction<string>>;
}) {
  const handleOpen = (event: Event) => {
    const app = getMicroFrontendByOpenEvent(event.type);
    if (!app) return;

    const tabId = (event as CustomEvent<{ tabId: string }>).detail?.tabId ?? `${app.id}-${Date.now()}`;
    const existingTab = docTabsRef.current.find((tab) => tab.microFrontendId === app.id);
    if (existingTab) {
      setActiveDocTabId(existingTab.id);
      return;
    }

    setDocTabs((prev) => [...prev, { id: tabId, title: app.tabTitle, microFrontendId: app.id } as T]);
    setActiveDocTabId(tabId);
  };

  MICRO_FRONTEND_APPS.forEach((app) => window.addEventListener(app.openEvent, handleOpen));
  return () => MICRO_FRONTEND_APPS.forEach((app) => window.removeEventListener(app.openEvent, handleOpen));
}
