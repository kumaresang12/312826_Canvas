// The old `web` app's root, adapted to run inside the Canvas shell.
//
// Mirrors web/src/main.tsx's provider tree (ThemeProvider → AuthProvider → ProjectsProvider),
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
import { I18nextProvider } from 'react-i18next';

import { AuthProvider } from '@/auth/context/AuthProvider';
import { LegacyChromeProvider } from '@/contexts/LegacyChromeContext';
import { ProjectsProvider } from '@/contexts/ProjectsContext';
import i18n from '@/i18n/config';
import { ThemeProvider } from '@/theme';

import { LegacyRoutes } from './LegacyRoutes';
import { ThemeModeBridge } from '../../../src/theme/ThemeModeBridge';

import '@/monaco-env';

// New sidebar is active by default (VITE_NEW_SIDEBAR unset or any value other than 'false').
// Set VITE_NEW_SIDEBAR=false to roll back to the legacy chrome — e.g. on a visual regression.
const hideLegacyChrome = import.meta.env.VITE_NEW_SIDEBAR !== 'false';

export const LegacyApp: React.FC = () => (
  <I18nextProvider i18n={i18n}>
    <LegacyChromeProvider value={{ hideLegacyChrome }}>
      <ThemeProvider initialTenant="default" initialMode="light">
        <ThemeModeBridge />
        <AuthProvider>
          <ProjectsProvider>
            <LegacyRoutes />
          </ProjectsProvider>
        </AuthProvider>
      </ThemeProvider>
    </LegacyChromeProvider>
  </I18nextProvider>
);
