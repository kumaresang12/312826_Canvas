import React from 'react';
import { AuthProvider } from '@/auth/context/AuthProvider';
import { ThemeProvider } from '@/theme';
import { ThemeModeBridge } from '../../../src/theme/ThemeModeBridge';
import { DashboardShellHost } from './DashboardShellHost';

/**
 * Wraps legacy web/ components with the same providers LegacyApp provides,
 * so they work correctly when rendered as standalone plugin routes outside
 * the LegacyApp tree.
 *
 * AuthProvider: shimmed — reads from the shell's auth (CanvasProvider > AuthProvider),
 * then exposes web's AuthContextValue shape so legacy components are unchanged.
 *
 * ThemeProvider: web's own tenant-themed CSS variable injection (WorklistView uses useTheme).
 * ThemeModeBridge: keeps shell + legacy light/dark in sync (sidebar/header migration).
 *
 * DashboardShellHost: height/overflow bridge for tabular chrome — covers gallery and
 * every sibling tab opened from it (EM, AMS, Worklist, User Dashboard).
 *
 * Note: ProjectsProvider is intentionally omitted. DashboardGallery does not consume
 * useProjects(); including it caused a redundant GET /v1/projects on every dashboard mount
 * alongside the shell's SidebarDataContext fetch.
 */
export const LegacyProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AuthProvider>
    <ThemeProvider initialTenant="default" initialMode="light">
      <ThemeModeBridge />
      <DashboardShellHost>{children}</DashboardShellHost>
    </ThemeProvider>
  </AuthProvider>
);
