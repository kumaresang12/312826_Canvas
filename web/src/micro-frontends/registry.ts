import type { ComponentType } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';

import type { DashboardGalleryItem } from '../components/dashboard/DashboardGallery';

export type MicroFrontendId = 'enterprise-memory-admin' | 'ams-dashboard';

export type MicroFrontendOpenEvent = `open-${MicroFrontendId}`;

/** Local module federation wiring (Canvas dev server → remote preview server). */
export type MicroFrontendDevRemote = {
  /** Proxied on Canvas in local dev, e.g. /riai/canvas-em-web → remote preview. */
  proxyPath: string;
  /** Remote `vite preview` origin. */
  previewOrigin: string;
  /** Path to remoteEntry on the preview server (usually /assets/remoteEntry.js). */
  remoteEntryPath: string;
  /** Path from `web/` to the cloned remote package (sibling of 312826_Canvas). */
  packagePath: string;
};

export type MicroFrontendAppConfig = {
  id: MicroFrontendId;
  /** Federation `remotes` key in vite.config. */
  remoteName: string;
  /** Exposed module name (matches remote `exposes` key without `./`). */
  exposedModule: string;
  dev: MicroFrontendDevRemote;
  tabTitle: string;
  openEvent: MicroFrontendOpenEvent;
  route?: string;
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

/** Register child apps here. Keep `dev` paths in sync with `scripts/start-remotes.mjs`. */
export const MICRO_FRONTEND_APPS: MicroFrontendAppConfig[] = [
  {
    id: 'enterprise-memory-admin',
    remoteName: 'canvasEmWeb',
    exposedModule: 'EnterpriseMemoryAdminApp',
    dev: {
      proxyPath: '/riai/canvas-em-web',
      previewOrigin: 'http://localhost:5174',
      remoteEntryPath: '/assets/remoteEntry.js',
      packagePath: '../../312826_canvas-enterprise-memory/web',
    },
    tabTitle: 'Enterprise Memory Admin',
    openEvent: 'open-enterprise-memory-admin',
    route: '/home/enterprise-memory-admin',
    gallery: {
      title: 'Enterprise Memory Admin',
      thumbnailKind: 'enterprise-memory-admin',
      group: 'recent',
    },
  },
  {
    id: 'ams-dashboard',
    remoteName: 'ams-dashboard',
    exposedModule: 'plugin',
    dev: {
      proxyPath: '/riai/ams-dashboard',
      previewOrigin: 'http://localhost:5175',
      remoteEntryPath: '/remoteEntry.js',
      packagePath: '../../312826_AMS-Modules/mfe',
    },
    tabTitle: 'AMS Incident management',
    openEvent: 'open-ams-dashboard',
    gallery: {
      title: 'AMS Incident management',
      thumbnailKind: 'ams',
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

/** URL the browser loads in local dev (Canvas proxy → remote preview). */
export function getMicroFrontendDevRemoteEntryUrl(
  app: MicroFrontendAppConfig,
  canvasOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
): string {
  return `${canvasOrigin}${app.dev.proxyPath}${app.dev.remoteEntryPath}`;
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

/** One static import per app (resolved via module federation at runtime). */
export const MICRO_FRONTEND_LOADERS: Record<MicroFrontendId, MicroFrontendLoader> = {
  'enterprise-memory-admin': () => import('canvasEmWeb/EnterpriseMemoryAdminApp'),
  'ams-dashboard': () => import('ams-dashboard/plugin'),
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

    const detail = (event as CustomEvent<{
      tabId?: string;
      chatSessionId?: string;
      forceAskAi?: boolean;
    }>).detail;

    // Remediate opens carry chat context — legacy Canvas tab handles those.
    if (app.id === 'ams-dashboard' && (detail?.chatSessionId || detail?.forceAskAi)) {
      return;
    }

    const tabId = detail?.tabId ?? `${app.id}-${Date.now()}`;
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
