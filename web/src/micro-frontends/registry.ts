import { loadPlugin } from '@riai/canvas-federation/runtime';
import type { ComponentType } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';

import type { DashboardGalleryItem } from '../components/dashboard/DashboardGallery';

export type MicroFrontendId = 'enterprise-memory-admin' | 'my-new-app';

export type MicroFrontendOpenEvent = `open-${MicroFrontendId}`;

export type MicroFrontendAppConfig = {
  id: MicroFrontendId;
  /** Module Federation v2 remote name — matches the `name` in createPluginConfig(). */
  remoteId: string;
  /** Entry URL for the remote — VITE_EM_REMOTE_URL is baked at build time; falls back to same-origin path resolved at runtime. */
  remoteEntry: string;
  /** Path from `web/` to the cloned remote package (for error messages). */
  packagePath: string;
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

/** Register child apps here. Keep remote entry paths in sync with each remote's vite.config.ts. */
export const MICRO_FRONTEND_APPS: MicroFrontendAppConfig[] = [
  {
    id: 'enterprise-memory-admin',
    remoteId: 'enterprise-memory-admin',
    // VITE_EM_REMOTE_URL overrides the default same-origin path for non-standard deployments.
    remoteEntry:
      (import.meta.env.VITE_EM_REMOTE_URL as string | undefined)?.trim() ||
      `${typeof window !== 'undefined' ? window.location.origin : ''}/riai/canvas-em-web/remoteEntry.js`,
    packagePath: '../../312826_canvas-enterprise-memory/web',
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
    id: 'my-new-app',
    remoteId: 'my-new-app',
    remoteEntry:
      (import.meta.env.VITE_MY_NEW_APP_REMOTE_URL as string | undefined)?.trim() ||
      'http://localhost:5175/remoteEntry.js',
    packagePath: '../../my-new-app',
    tabTitle: 'My New App',
    openEvent: 'open-my-new-app',
    route: '/home/my-new-app',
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
  'my-new-app': async () => {
    const app = getMicroFrontendApp('my-new-app');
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
