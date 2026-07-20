import { loadPlugin } from '@riai/canvas-federation/runtime';
import type { ComponentType } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';

import type { DashboardGalleryItem } from '../components/dashboard/DashboardGallery';

export type MicroFrontendId = 'enterprise-memory-admin' | 'talent-acquisition';

export type MicroFrontendOpenEvent = `open-${MicroFrontendId}`;

export type MicroFrontendAppConfig = {
  id: MicroFrontendId;
  /** Module Federation v2 remote name — matches the `name` in createPluginConfig(). */
  remoteId: string;
  remoteName: string; // For Module Federation, must match remoteId
  /** Entry URL for the remote — VITE_EM_REMOTE_URL is baked at build time; falls back to same-origin path resolved at runtime. */
  remoteEntry: string;
  /** Path from `web/` to the cloned remote package (for error messages). */
  packagePath: string;
  tabTitle: string;
  openEvent: MicroFrontendOpenEvent;
  route?: string;
  dev: {
    proxyPath: string; // e.g. /riai/canvas-em-web/
    remoteEntryPath: string; // e.g. assets/remoteEntry.js
    previewOrigin: string; // e.g. http://localhost:5173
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
    remoteName: 'enterprise-memory-admin',
    // VITE_EM_REMOTE_URL overrides the default same-origin path for non-standard deployments.
    remoteEntry:
      (import.meta.env.VITE_EM_REMOTE_URL as string | undefined)?.trim() ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-em-web/remoteEntry.js`,
    packagePath: '../../312826_canvas-enterprise-memory/web',
    tabTitle: 'Enterprise Memory Admin',
    openEvent: 'open-enterprise-memory-admin',
    route: '/home/enterprise-memory-admin',
    dev: {
      proxyPath: '/riai/canvas-em-web/',
      remoteEntryPath: 'assets/remoteEntry.js',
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
