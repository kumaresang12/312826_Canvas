import type { TFunction } from 'i18next';

import { ROUTE_PATHS } from '../router/paths';

const APP_TITLE_SUFFIX = 'REINVENTION.AI';

const ROUTE_TITLE_KEY_BY_SEGMENT = {
  home: 'routes?.home',
  dashboard: 'routes?.dashboard',
  worklist: 'routes?.worklist',
  marketplace: 'routes?.marketplace',
  projects: 'routes?.projects',
  agents: 'routes?.agents',
  favorites: 'routes?.favorites',
  collections: 'routes?.collections',
  'ams-incidents': 'routes?.amsIncidents',
  support: 'routes?.support',
  'enterprise-memory-admin': 'routes?.enterpriseMemoryAdmin',
  'prompt-library': 'routes?.promptLibrary',
  archive: 'routes?.archive',
  'review-and-publish': 'routes?.reviewAndPublish',
} as const;

export function resolveRouteTitleKey(pathname: string): string | null {
  if (pathname === ROUTE_PATHS.LOGIN || pathname === ROUTE_PATHS.HOME) {
    return 'routes?.home';
  }

  if (
    pathname === ROUTE_PATHS.PLAYGROUND ||
    pathname.startsWith(`${ROUTE_PATHS.PLAYGROUND}/`)
  ) {
    return 'routes?.playground';
  }

  if (pathname === ROUTE_PATHS.PROMPT_LIBRARY) {
    return 'routes?.promptLibrary';
  }

  const segments = pathname.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1];
  const prevSegment = segments[segments.length - 2];

  if (prevSegment === 'projects' && lastSegment && lastSegment !== 'projects') {
    return 'routes?.projectDetail';
  }

  if (lastSegment && lastSegment in ROUTE_TITLE_KEY_BY_SEGMENT) {
    return ROUTE_TITLE_KEY_BY_SEGMENT[
      lastSegment as keyof typeof ROUTE_TITLE_KEY_BY_SEGMENT
    ];
  }

  if (pathname.includes('/agents/create') || pathname.includes('/agents/edit')) {
    return 'routes?.createAgent';
  }

  return null;
}

export function formatDocumentTitle(
  routeTitleKey: string | null,
  t: TFunction,
): string {
  if (!routeTitleKey) {
    return APP_TITLE_SUFFIX;
  }

  return `${t(routeTitleKey)} | ${APP_TITLE_SUFFIX}`;
}
