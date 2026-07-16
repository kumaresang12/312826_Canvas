import React from 'react';
import { AuthProvider } from '@/auth/context/AuthProvider';
import { LegacyChromeProvider } from '@/contexts/LegacyChromeContext';
import { ProjectsProvider } from '@/contexts/ProjectsContext';
import { ThemeProvider } from '@/theme';
import JourneyPage from '@/pages/JourneyPage';
import { LegacyCanvasEventBridge } from './LegacyCanvasEventBridge';
import './canvas-shell.css';

/**
 * Mounts the legacy Chat+Canvas workspace inside the new shell.
 *
 * Provider tree mirrors LegacyApp — all the same providers are needed because
 * JourneyPage → AppShell → Canvas are deeply coupled to them. Key differences:
 *
 *   - hideLegacyChrome: true  — suppresses AppShell's own Header + Sidebar
 *     (shell already owns those)
 *   - No LegacyRoutes — JourneyPage is mounted directly at the shell route
 *
 * data-canvas-shell-host scopes the canvas-shell.css sizing corrections to
 * this subtree only.
 */
export const CanvasPage: React.FC = () => (
  <LegacyChromeProvider value={{ hideLegacyChrome: true }}>
    <ThemeProvider initialTenant="default" initialMode="light">
      <AuthProvider>
        <ProjectsProvider>
          <div data-canvas-shell-host="" style={{ height: '100%', minHeight: 0, overflow: 'hidden' }}>
            <LegacyCanvasEventBridge />
            <JourneyPage />
          </div>
        </ProjectsProvider>
      </AuthProvider>
    </ThemeProvider>
  </LegacyChromeProvider>
);
