import { lazy, useEffect, type ComponentType } from 'react';
import type { RouteObject } from 'react-router-dom';

import { ProtectedRoute } from '../auth/components/ProtectedRoute';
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
) as unknown as ComponentType<Record<string, never>>;
const LoginPage = lazy(() => import('../pages/LoginPage'));
const AuthLogoutPage = lazy(() => import('../pages/AuthLogoutPage'));
const EarlyPreviewPage = lazy(() => import('../pages/EarlyPreviewPage'));
const MicroSitePage = lazy(() => import('../pages/micro-site'));
const DigitalCorePage = lazy(() => import('../pages/micro-site/DigitalCorePage'));
const CybersecurityPage = lazy(() => import('../pages/micro-site/CybersecurityPage'));
const FinancePage = lazy(() => import('../pages/micro-site/FinancePage'));
const IndustryEnterprisePage = lazy(() => import('../pages/micro-site/IndustryEnterprisePage'));
const SupplyChainEngineeringPage = lazy(() => import('../pages/micro-site/SupplyChainEngineeringPage'));
const SongPage = lazy(() => import('../pages/micro-site/SongPage'));
const WhyReinventionPage = lazy(() => import('../pages/micro-site/WhyReinventionPage'));
const LearnPage = lazy(() => import('../pages/micro-site/LearnPage'));
const ConnectPage = lazy(() => import('../pages/micro-site/ConnectPage'));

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
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const CollectionsPage = lazy(() => import('../pages/CollectionsPage'));
const ProjectsPage = lazy(() => import('../pages/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('../pages/ProjectDetailPage'));
const AgentsPage = lazy(() => import('../pages/AgentsPage'));
const AgentNewPage = lazy(() => import('../pages/AgentNewPage'));
const AgentDetailPage = lazy(() => import('../pages/AgentDetailPage'));
const WorklistPage = lazy(() => import('../pages/WorklistPage'));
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
  { path: ROUTE_PATHS.LOGIN, element: <LoginPage /> },
  { 
    path: ROUTE_PATHS.MICROSITE, 
    element: <MicroSitePage />,
    handle: {
      bypassLayout: true,
    },
  },
  { 
    path: ROUTE_PATHS.EXPLORE_DIGITAL_CORE, 
    element: <DigitalCorePage />,
    handle: {
      bypassLayout: true,
    },
  },
  { 
    path: ROUTE_PATHS.EXPLORE_CYBERSECURITY, 
    element: <CybersecurityPage />,
    handle: {
      bypassLayout: true,
    },
  },
  { 
    path: ROUTE_PATHS.EXPLORE_FINANCE, 
    element: <FinancePage />,
    handle: {
      bypassLayout: true,
    },
  },
  { 
    path: ROUTE_PATHS.EXPLORE_INDUSTRY_ENTERPRISE, 
    element: <IndustryEnterprisePage />,
    handle: {
      bypassLayout: true,
    },
  },
  { 
    path: ROUTE_PATHS.EXPLORE_SUPPLY_CHAIN, 
    element: <SupplyChainEngineeringPage />,
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.EXPLORE_SONG,
    element: <SongPage />,
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.WHY_REINVENTION_AI,
    element: <WhyReinventionPage />,
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.LEARN,
    element: <LearnPage />,
    handle: {
      bypassLayout: true,
    },
  },
  {
    path: ROUTE_PATHS.CONNECT,
    element: <ConnectPage />,
    handle: {
      bypassLayout: true,
    },
  },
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
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'collections', element: <CollectionsPage /> },
      { path: 'projects', element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectDetailPage /> },
      { path: 'archive/:projectId', element: <ProjectDetailPage /> },
      { path: 'agents', element: <AgentsPage /> },
      { path: 'agents/new', element: <AgentNewPage /> },
      { path: 'agents/:agentId', element: <AgentDetailPage /> },
      { path: 'worklist', element: <WorklistPage /> },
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
  { path: ROUTE_PATHS.DASHBOARD, element: <DashboardPage /> },
  {
    path: ROUTE_PATHS.REVIEW_AND_PUBLISH,
    element: (
      <ProtectedRoute>
        <ReviewAndPublish />
      </ProtectedRoute>
    ),
    handle: {
      bypassLayout: true,
    },
  },
  { path: ROUTE_PATHS.WORKLIST, element: <WorklistPage /> },
  { path: ROUTE_PATHS.FAVORITES, element: <FavoritesPage /> },
  { path: '*', element: <NotFoundPage /> },
];
