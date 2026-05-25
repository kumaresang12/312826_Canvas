import type { RouteObject } from 'react-router-dom';

import { AuthCallback } from '../auth/components/AuthCallback';
import { ProtectedRoute } from '../auth/components/ProtectedRoute';
import { UMP_ACCESS_GROUPS } from '../auth/authUtils';
import Layout from '../components/Layout';
import Loader from '../components/Loader';
import { ReviewAndPublish } from '../components/agent-creation/ReviewAndPublish';
import SuccessToastExample from '../components/successToastExample';
import AuthLogoutPage from '../pages/AuthLogoutPage';
import CanvasPage from '../pages/CanvasPage';
import CollectionsPage from '../pages/CollectionsPage';
import DashboardPage from '../pages/DashboardPage';
import DropdownDemo from '../pages/DropdownDemo';
import ExampleScreen from '../pages/ExampleScreen';
import EarlyPreviewPage from '../pages/EarlyPreviewPage';
import FavoritesPage from '../pages/FavoritesPage';
import HomePage from '../pages/HomePage';
import HelpSupportPage from '../pages/HelpSupportPage';
import IconShowcasePage from '../pages/IconShowcasePage';
import JourneyPage from '../pages/JourneyPage';
import LoginPage from '../pages/LoginPage';
import BriefsPage from '../pages/BriefsPage';
import MarketplacePage from '../pages/MarketplacePage';
import NotFoundPage from '../pages/NotFoundPage';
import AgentDetailPage from '../pages/AgentDetailPage';
import AgentsPage from '../pages/AgentsPage';
import AgentNewPage from '../pages/AgentNewPage';
import ProjectDetailPage from '../pages/ProjectDetailPage';
import ProjectsPage from '../pages/ProjectsPage';
import PromptLibrary from '../pages/PromptLibrary';
import TypographyDemo from '../pages/TypographyDemo';
import UmpBriefEditPage from '../pages/UmpBriefEditPage';
import UmpBriefNewPage from '../pages/UmpBriefNewPage';
import UmpProjectDetailPage from '../pages/UmpProjectDetailPage';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';
import WorklistPage from '../pages/WorklistPage';
import { ROUTE_PATHS, type RoutePath } from './paths';

export { ROUTE_PATHS };
export type { RoutePath };

export const routes: RouteObject[] = [
  { path: ROUTE_PATHS.LOGIN, element: <LoginPage /> },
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
      { index: true, element: <HomePage /> },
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
  // ---- UMP brief-authoring routes ----------------------------------------
  // SC-4: All UMP screens are gated by UMP_ACCESS_GROUPS (marketeer OR
  // platform_admin). Mirrors the backend gate in briefing/auth.py.
  // Fine-grained role checks (e.g. approve-only for managers) are a follow-up.
  {
    path: `${ROUTE_PATHS.HOME}/briefs`,
    element: (
      <ProtectedRoute requiredGroups={UMP_ACCESS_GROUPS}>
        <BriefsPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/ump/projects/:projectId`,
    element: (
      <ProtectedRoute requiredGroups={UMP_ACCESS_GROUPS}>
        <UmpProjectDetailPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/projects/:projectId/brief/new`,
    element: (
      <ProtectedRoute requiredGroups={UMP_ACCESS_GROUPS}>
        <UmpBriefNewPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  {
    path: `${ROUTE_PATHS.HOME}/projects/:projectId/brief/:briefId`,
    element: (
      <ProtectedRoute requiredGroups={UMP_ACCESS_GROUPS}>
        <UmpBriefEditPage />
      </ProtectedRoute>
    ),
    handle: { bypassLayout: true },
  },
  { path: '*', element: <NotFoundPage /> },
];
