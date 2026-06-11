import type { RouteObject } from 'react-router-dom';

import { AuthCallback } from '../auth/components/AuthCallback';
import { ProtectedRoute } from '../auth/components/ProtectedRoute';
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
import AppsPage from '../pages/AppsPage';
import ArchivePage from '../pages/ArchivePage';
import MemoryPage from '../pages/MemoryPage';
import SettingsPage from '../pages/SettingsPage';
import WorkflowPage from '../pages/WorkflowPage';
import ProjectDetailPage from '../pages/ProjectDetailPage';
import ProjectsPage from '../pages/ProjectsPage';
import PromptLibrary from '../pages/PromptLibrary';
import TypographyDemo from '../pages/TypographyDemo';
import UmpBriefEditPage from '../pages/UmpBriefEditPage';
import UmpBriefNewPage from '../pages/UmpBriefNewPage';
import UmpInsightNewPage from '../pages/UmpInsightNewPage';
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
    // RIAI-6535: Marketing Insights landing ("Start your insight"). Top-level
    // module surface (PI2 entry model) — project-first entry is RIAI-6103.
    path: `${ROUTE_PATHS.HOME}/insights`,
    element: (
      <ProtectedRoute requiredGroups={['312826-RIAI-ump-N-marketeer']}>
        <UmpInsightNewPage />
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
