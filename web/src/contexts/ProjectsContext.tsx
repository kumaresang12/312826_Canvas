import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import type { ListProjectItem } from '../api/session-api';
import { useListProjects } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';

/**
 * Projects Context
 *
 * Single source of truth for the saved projects list.
 * Automatically fetches projects from the Projects Service (GET /v1/projects/) on mount when user is authenticated.
 * Exposes a `refreshProjects` function to manually re-fetch projects.
 * Projects are also appended locally when the user clicks "Save" in ProjectConfigurationTabs
 * so the sidebar updates immediately without waiting for a refetch.
 * Consumed by Sidebar to render the Projects accordion.
 */
export interface Project {
  project_id: string;
  project_name: string;
}

export interface ProjectsContextValue {
  projects: Project[];
  hasCreatedProject: boolean;
  /** Add a project locally (optimistic update after create). */
  addProject: (name: string, projectId?: string) => void;
  /** Re-fetch projects from the backend. */
  refreshProjects: () => void;
  /** True while the initial fetch is in progress. */
  loading: boolean;
}

const ProjectsContext = createContext<ProjectsContextValue | undefined>(undefined);

/** Map API item to the minimal shape consumed by the sidebar. */
function toProject(item: ListProjectItem): Project {
  return { project_id: item.project_id, project_name: item.project_name };
}

export const ProjectsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [hasCreatedProject, setHasCreatedProject] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);
  const listProjects = useListProjects();
  const { status: authStatus } = useAuth();

  const fetchProjects = useCallback(() => {
    setLoading(true);
    listProjects()
      .then((items) => {
        const serviceProjects = items.map(toProject);
        // Merge with existing projects to preserve optimistic updates that might not be in the Projects Service yet
        setProjects((prev) => {
          const serviceProjectIds = new Set(serviceProjects.map((p) => p.project_id));
          const serviceProjectNames = new Set(
            serviceProjects.map((p) => p.project_name.toLowerCase())
          );
          // Keep optimistic projects that aren't represented in the Projects Service response yet (by id OR name)
          const optimisticProjects = prev.filter(
            (p) =>
              !serviceProjectIds.has(p.project_id) &&
              !serviceProjectNames.has(p.project_name.toLowerCase())
          );
          // Place optimistic projects first so newly created projects remain at the top of the list,
          // then append authoritative Projects Service results.
          return [...optimisticProjects, ...serviceProjects];
        });
      })
      .catch((err) => console.error('[ProjectsContext] Failed to fetch projects', err))
      .finally(() => setLoading(false));
  }, [listProjects]);

  const addProject = useCallback((name: string, projectId?: string) => {
    setProjects((prev) => [
      { project_id: projectId ?? Date.now().toString(), project_name: name },
      ...prev,
    ]);
    setHasCreatedProject(true);
  }, []);

  // Fetch projects on mount when user is authenticated
  useEffect(() => {
    if (authStatus === 'authenticated' && !hasInitialized) {
      // Only fetch once when authenticated and not yet initialized
      setHasInitialized(true);
      fetchProjects();
    } else if (authStatus === 'unauthenticated' && hasInitialized) {
      // Reset initialization flag when user logs out, so projects will be fetched again on next login
      setHasInitialized(false);
      setProjects([]);
    }
  }, [authStatus, hasInitialized, fetchProjects]);

  return (
    <ProjectsContext.Provider
      value={{ projects, hasCreatedProject, addProject, refreshProjects: fetchProjects, loading }}
    >
      {children}
    </ProjectsContext.Provider>
  );
};

export function useProjects(): ProjectsContextValue {
  const context = useContext(ProjectsContext);
  if (context === undefined) {
    throw new Error('useProjects must be used within a ProjectsProvider');
  }
  return context;
}
