import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import type { ListProjectItem } from '../api/session-api';
import { useListProjects } from '../api/session-api';
import { useAuth } from '../auth/hooks/useAuth';

/**
 * Projects context — sidebar list + optimistic create. Does not duplicate dashboard
 * `fetchListProjects` calls; dashboard loads its own data on route.
 */
export interface Project {
  project_id: string;
  project_name: string;
}

export interface ProjectsContextValue {
  projects: Project[];
  hasCreatedProject: boolean;
  addProject: (name: string, projectId?: string) => void;
  /** Remove a project locally (e.g. after delete); avoids merge keeping stale server-backed rows. */
  removeProject: (projectId: string) => void;
  /** Update display name locally (e.g. after rename PUT). */
  updateProjectName: (projectId: string, name: string) => void;
  /** Re-fetch projects from the backend. */
  refreshProjects: () => void;
  loading: boolean;
}

const ProjectsContext = createContext<ProjectsContextValue | undefined>(undefined);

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
      .then((result) => {
        const serviceProjects = result.all.map(toProject);
        setProjects((prev) => {
          const serviceProjectIds = new Set(serviceProjects.map((p) => p.project_id));
          const serviceProjectNames = new Set(
            serviceProjects.map((p) => p.project_name.toLowerCase()),
          );
          const optimisticProjects = prev.filter(
            (p) =>
              !serviceProjectIds.has(p.project_id) &&
              !serviceProjectNames.has(p.project_name.toLowerCase()),
          );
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

  const removeProject = useCallback((projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.project_id !== projectId));
  }, []);

  const updateProjectName = useCallback((projectId: string, name: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.project_id === projectId ? { ...p, project_name: name } : p))
    );
  }, []);

  // Fetch projects on mount when user is authenticated
  useEffect(() => {
    if (authStatus === 'authenticated' && !hasInitialized) {
      setHasInitialized(true);
      fetchProjects();
    } else if (authStatus === 'unauthenticated' && hasInitialized) {
      setHasInitialized(false);
      setProjects([]);
    }
  }, [authStatus, hasInitialized, fetchProjects]);

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        hasCreatedProject,
        addProject,
        removeProject,
        updateProjectName,
        refreshProjects: fetchProjects,
        loading,
      }}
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
