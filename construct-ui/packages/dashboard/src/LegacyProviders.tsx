import React from 'react';
import { AuthProvider } from '@/auth/context/AuthProvider';
import { ThemeProvider } from '@/theme';
import { ProjectsProvider } from '@/contexts/ProjectsContext';

/**
 * Wraps legacy web/ components with the same providers LegacyApp provides,
 * so they work correctly when rendered as standalone plugin routes outside
 * the LegacyApp tree.
 *
 * AuthProvider: shimmed — reads from the shell's auth (CanvasProvider > AuthProvider),
 * then exposes web's AuthContextValue shape so legacy components are unchanged.
 *
 * ThemeProvider: web's own tenant-themed CSS variable injection (WorklistView uses useTheme).
 *
 * ProjectsProvider: provides the projects list/selection context used across legacy pages.
 */
export const LegacyProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AuthProvider>
    <ThemeProvider initialTenant="default" initialMode="light">
      <ProjectsProvider>
        {children}
      </ProjectsProvider>
    </ThemeProvider>
  </AuthProvider>
);
