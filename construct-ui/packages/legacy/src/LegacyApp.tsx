// The old `web` app's root, adapted to run inside the Canvas shell.
//
// Mirrors web/src/main.tsx's provider tree (LocaleProvider → ThemeProvider → AuthProvider → ProjectsProvider),
// but renders LegacyRoutes (descendant routing via useRoutes) instead of the old AppRouter —
// because the Canvas shell already provides the <BrowserRouter>, and a second
// createBrowserRouter/RouterProvider would nest routers and conflict.
//
// Sources come from ../../../web via construct-ui's `@` alias (no copy; web stays the source of
// truth until strangled).
//
// NOTE: dev-only window stubs from web/src/main.tsx (triggerJourneyEvent, __injectMcpUI,
// triggerProjectConfiguration, loadMockJourneyDraft) are not ported yet — they only suppress
// "not defined" console warnings before a page wires the real impl.
import React from 'react';

import { AuthProvider } from '@/auth/context/AuthProvider';
import { LocaleProvider } from '@/contexts/LocaleProvider';
import { ProjectsProvider } from '@/contexts/ProjectsContext';
import { ThemeProvider } from '@/theme';

import { LegacyRoutes } from './LegacyRoutes';

import './styles/legacy.css';
import '@/monaco-env';
import '@/styles/index.scss';

export const LegacyApp: React.FC = () => (
  <LocaleProvider>
    <ThemeProvider initialTenant="default" initialMode="light">
      <AuthProvider>
        <ProjectsProvider>
          <LegacyRoutes />
        </ProjectsProvider>
      </AuthProvider>
    </ThemeProvider>
  </LocaleProvider>
);