import { lazy, useEffect } from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';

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
const LegacyLibraryRedirectPage = lazy(() => import('../pages/LegacyLibraryRedirectPage'));
const EnterpriseMemoryAdminPage = lazy(() =>
  import('../micro-frontends/MicroFrontendHost').then((module) => ({
    default: module.EnterpriseMemoryAdminPage,
  })),
);
const ControlPlanePage = lazy(() =>
  import('../micro-frontends/MicroFrontendHost').then((module) => ({
    default: module.ControlPlanePage,
  })),
);
const TalentAcquisitionPage = lazy(() =>
  import('../micro-frontends/MicroFrontendHost').then((module) => ({
    default: module.TalentAcquisitionPage,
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

export { ROUTE_PATHS };
export type { RoutePath };

export const routes: RouteObject[] = [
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
      { path: 'archive/:projectId', element: <ProjectDetailPage /> },
      { path: 'agents', element: <AgentsPage /> },
      { path: 'agents/new', element: <AgentNewPage /> },
      { path: 'agents/:agentId', element: <AgentDetailPage /> },
      { path: 'worklist', element: <WorklistPage /> },
      { path: 'enterprise-memory-admin', element: <EnterpriseMemoryAdminPage /> },
      { path: 'talent-acquisition', element: <TalentAcquisitionPage /> },
      { path: 'favorites', element: <FavoritesPage /> },
      { path: 'support', element: <HelpSupportPage /> },
      { path: 'control-plane', element: <ControlPlanePage /> },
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
  {
    path: '/library',
    element: (
      <ProtectedRoute>
        <LegacyLibraryRedirectPage />
      </ProtectedRoute>
    ),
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
  { path: ROUTE_PATHS.TALENT_ACQUISITION, element: <TalentAcquisitionPage /> },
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
  // Keep old direct links working, but always render Worklist through the app shell.
  {
    path: ROUTE_PATHS.WORKLIST,
    element: <Navigate replace to={`${ROUTE_PATHS.HOME}${ROUTE_PATHS.WORKLIST}`} />,
  },
  { path: ROUTE_PATHS.FAVORITES, element: <FavoritesPage /> },
  { path: '*', element: <NotFoundPage /> },
];
