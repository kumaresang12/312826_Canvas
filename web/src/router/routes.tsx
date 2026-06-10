import { lazy, useEffect } from 'react';
import type { RouteObject } from 'react-router-dom';

import { ProtectedRoute } from '../auth/components/ProtectedRoute';
import AmsDashboardPage from '../pages/AmsDashboardPage';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import { ROUTE_PATHS, type RoutePath } from './paths';

const AuthCallback = lazy(() =>
  import('../auth/components/AuthCallback').then((module) => ({
    default: module.AuthCallback,
  }))
);
const ReviewAndPublish = lazy(() =>
  import('../components/agent-creation/ReviewAndPublish').then((module) => ({
    default: module.ReviewAndPublish,
  }))
);
const LoginPage = lazy(() => import('../pages/LoginPage'));
const AuthLogoutPage = lazy(() => import('../pages/AuthLogoutPage'));
const EarlyPreviewPage = lazy(() => import('../pages/EarlyPreviewPage'));

let hasPreloadedJourneyPage = false;
const preloadJourneyPage = () => {
  if (hasPreloadedJourneyPage) {
    return;
  }
  hasPreloadedJourneyPage = true;
  void import('../pages/JourneyPage');
};

const HomePage = lazy(() => import('../pages/HomePage'));
const HomePageWithJourneyPreload = () => {
  useEffect(() => {
    const schedulePreload = () => {
      if ('requestIdleCallback' in window) {
        const idleId = window.requestIdleCallback(() => {
          preloadJourneyPage();
        });

        return () => window.cancelIdleCallback(idleId);
      }

      const timeoutId = setTimeout(() => {
        preloadJourneyPage();
      }, 0);

      return () => clearTimeout(timeoutId);
    };

    if (document.readyState === 'complete') {
      return schedulePreload();
    }

    let cleanup: (() => void) | undefined;
    const onWindowLoad = () => {
      cleanup = schedulePreload();
    };

    window.addEventListener('load', onWindowLoad, { once: true });

    return () => {
      window.removeEventListener('load', onWindowLoad);
      cleanup?.();
    };
  }, []);

  return <HomePage />;
};
const CanvasPage = lazy(() => import('../pages/CanvasPage'));
const ExampleScreen = lazy(() => import('../pages/ExampleScreen'));
const TypographyDemo = lazy(() => import('../pages/TypographyDemo'));
const SuccessToastExample = lazy(() => import('../components/successToastExample'));
const DropdownDemo = lazy(() => import('../pages/DropdownDemo'));
const IconShowcasePage = lazy(() => import('../pages/IconShowcasePage'));
const MarketplacePage = lazy(() => import('../pages/MarketplacePage'));
const CollectionsPage = lazy(() => import('../pages/CollectionsPage'));
const ProjectsPage = lazy(() => import('../pages/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('../pages/ProjectDetailPage'));
const AgentsPage = lazy(() => import('../pages/AgentsPage'));
const AgentNewPage = lazy(() => import('../pages/AgentNewPage'));
const AgentDetailPage = lazy(() => import('../pages/AgentDetailPage'));
const WorklistPage = lazy(() => import('../pages/WorklistPage'));
const EnterpriseMemoryAdminPage = lazy(() =>
  import('../micro-frontends/MicroFrontendHost').then((module) => ({
    default: module.EnterpriseMemoryAdminPage,
  })),
);
const FavoritesPage = lazy(() => import('../pages/FavoritesPage'));
const HelpSupportPage = lazy(() => import('../pages/HelpSupportPage'));
const JourneyPage = lazy(() => import('../pages/JourneyPage'));
const PromptLibrary = lazy(() => import('../pages/PromptLibrary'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const UnauthorizedPage = lazy(() =>
  import('../pages/UnauthorizedPage').then((module) => ({
    default: module.UnauthorizedPage,
  }))
);

// Pages still referenced by route definitions but not in dev's lazy block.
// Kept from the UMP integration branch (carve-out merge); converted to lazy
// to match the code-splitting pattern dev adopted.
const AppsPage = lazy(() => import('../pages/AppsPage'));
const ArchivePage = lazy(() => import('../pages/ArchivePage'));
const MemoryPage = lazy(() => import('../pages/MemoryPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const WorkflowPage = lazy(() => import('../pages/WorkflowPage'));
const BriefsPage = lazy(() => import('../pages/BriefsPage'));
const UmpBriefEditPage = lazy(() => import('../pages/UmpBriefEditPage'));
const UmpBriefNewPage = lazy(() => import('../pages/UmpBriefNewPage'));
const UmpProjectDetailPage = lazy(() => import('../pages/UmpProjectDetailPage'));

export { ROUTE_PATHS };
export type { RoutePath };

export const routes: RouteObject[] = [
  { path: ROUTE_PATHS.LOGIN, element: <LoginPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: ROUTE_PATHS.AUTH_CALLBACK, element: <AuthCallback /> },
  { path: ROUTE_PATHS.LOGOUT, element: <AuthLogoutPage /> },
  { path: ROUTE_PATHS.UNAUTHORIZED, element: <UnauthorizedPage /> },
  {
    path: ROUTE_PATHS.EARLY_PREVIEW,
    element: <EarlyPreviewPage />,
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.HOME,
    element: (
      <ProtectedRoute>
        <Layout app />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <HomePageWithJourneyPreload /> },
      { path: 'canvas', element: <CanvasPage /> },
      { path: 'example', element: <ExampleScreen /> },
      { path: 'typography-demo', element: <TypographyDemo /> },
      { path: 'loader', element: <Loader /> },
      { path: 'icon-showcase', element: <IconShowcasePage /> },
      { path: 'success-toast', element: <SuccessToastExample /> },
      { path: 'dropdown-demo', element: <DropdownDemo /> },
      { path: 'marketplace', element: <MarketplacePage /> },
      { path: 'ams-incidents', element: <AmsDashboardPage /> },
      { path: 'collections', element: <CollectionsPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectDetailPage /> },
      { path: 'archive', element: <ArchivePage /> },
      { path: 'archive/:projectId', element: <ProjectDetailPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'apps', element: <AppsPage /> },
      { path: 'memory', element: <MemoryPage /> },
      { path: 'workflow', element: <WorkflowPage /> },
      { path: 'agents', element: <AgentsPage /> },
      { path: 'agents/new', element: <AgentNewPage /> },
      { path: 'agents/:agentId', element: <AgentDetailPage /> },
      { path: 'worklist', element: <WorklistPage /> },
      { path: 'enterprise-memory-admin', element: <EnterpriseMemoryAdminPage /> },
      { path: 'favorites', element: <FavoritesPage /> },
      { path: 'support', element: <HelpSupportPage /> },
    ],
  },
  {
    path: ROUTE_PATHS.STRATEGY,
    element: (
      <ProtectedRoute>
        <JourneyPage />
      </ProtectedRoute>
    ),
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.PLAYGROUND,
    element: (
      <ProtectedRoute>
        <JourneyPage />
      </ProtectedRoute>
    ),
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: `${ROUTE_PATHS.PLAYGROUND}/:chatSessionId`,
    element: (
      <ProtectedRoute>
        <JourneyPage />
      </ProtectedRoute>
    ),
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.PROMPT_LIBRARY,
    element: (
      <ProtectedRoute>
        <Layout app />
      </ProtectedRoute>
    ),
    children: [{ index: true, element: <PromptLibrary /> }],
    handle: {
      bypassLayout: true,
    },
  },
  { path: ROUTE_PATHS.MARKETPLACE, element: <MarketplacePage /> },
  {
    path: ROUTE_PATHS.DASHBOARD,
    element: (
      <ProtectedRoute>
        <JourneyPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}${ROUTE_PATHS.DASHBOARD}`,
    element: (
      <ProtectedRoute>
        <JourneyPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  { path: ROUTE_PATHS.AMS_INCIDENTS, element: <AmsDashboardPage /> },
  { path: ROUTE_PATHS.ENTERPRISE_MEMORY_ADMIN, element: <EnterpriseMemoryAdminPage /> },
  {
    path: ROUTE_PATHS.REVIEW_AND_PUBLISH,
    element: (
      <ProtectedRoute>
        <ReviewAndPublish
          agentState={{
            agentName: '',
            agentIcon: '',
            agentDescription: '',
            protocol: 'http',
          }}
          onNavigateTo={() => {}}
        />
      </ProtectedRoute>
    ),
    handle: {
      bypassLayout: true,
    },
  },
  { path: ROUTE_PATHS.WORKLIST, element: <WorklistPage /> },
  { path: ROUTE_PATHS.FAVORITES, element: <FavoritesPage /> },
  {
    path: `${ROUTE_PATHS.HOME}/briefs`,
    element: (
      <ProtectedRoute>
        <BriefsPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/ump/projects/:projectId`,
    element: (
      <ProtectedRoute>
        <UmpProjectDetailPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/projects/:projectId/brief/new`,
    element: (
      // SC-4: SPA route guard — coarse-grained Keycloak group check
      // (RIAI-4147). Fine-grained role mapping is a follow-up; UMP backend
      // mirrors the same group gate in briefing/auth.py.
      <ProtectedRoute requiredGroups={['312826-RIAI-ump-N-marketeer']}>
        <UmpBriefNewPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/projects/:projectId/brief/:briefId`,
    element: (
      // SC-4: same group gate on the edit canvas.
      <ProtectedRoute requiredGroups={['312826-RIAI-ump-N-marketeer']}>
        <UmpBriefEditPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  { path: '*', element: <NotFoundPage /> },
];
