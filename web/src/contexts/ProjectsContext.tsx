import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

import type { ListProjectItem } from '../api/session-api';
import { useListProjects } from '../api/session-api';

/**
 * Projects Context
 *
 * Single source of truth for the saved projects list.
 * Exposes a `refreshProjects` function that fetches the user's projects from the backend (GET /v1/projects/).
 * Projects are also appended locally when the user clicks "Save" in ProjectConfigurationTabs
 * so the sidebar updates immediately without waiting for a refetch.
 * Consumed by Sidebar to render the Projects accordion, which calls `refreshProjects` on mount
 * to perform the initial fetch.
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
  const listProjects = useListProjects();

  const fetchProjects = useCallback(() => {
    setLoading(true);
    listProjects()
      .then((items) => {
        const backendProjects = items.map(toProject);
        // Merge with existing projects to preserve optimistic updates that might not be in backend yet
        setProjects((prev) => {
          const backendProjectIds = new Set(backendProjects.map((p) => p.project_id));
          // Keep optimistic projects that aren't in backend response yet (by project_id)
          const optimisticProjects = prev.filter((p) => !backendProjectIds.has(p.project_id));
          // Combine: backend projects first (authoritative), then optimistic ones that aren't in backend yet
          // This prevents duplicates and ensures backend data takes precedence
          return [...backendProjects, ...optimisticProjects];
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
