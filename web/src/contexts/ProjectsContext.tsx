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
  /** Set of project IDs created by the current user (from created_by_me in API response). */
  createdByMeProjectIds: Set<string>;
  /**
   * Set of project IDs the current user can edit (owner OR editor on
   * `team_members`). Mirrors OPA's `project.metadata.edit` permission and
   * is used by the sidebar to gate the Rename context-menu item — Members
   * can't rename projects.
   */
  editableProjectIds: Set<string>;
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
  const [createdByMeProjectIds, setCreatedByMeProjectIds] = useState<Set<string>>(new Set());
  const [editableProjectIds, setEditableProjectIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);
  const listProjects = useListProjects();
  const { status: authStatus, user } = useAuth();
  const currentUserId = user?.id ?? null;

  const fetchProjects = useCallback(() => {
    setLoading(true);
    listProjects()
      .then((result) => {
        const createdByMeIds = new Set(result.created_by_me.map((p) => p.project_id));
        setCreatedByMeProjectIds(createdByMeIds);

        // editableProjectIds = owner OR editor. Mirrors OPA's
        // `project.metadata.edit` permission so Sidebar can disable the
        // Rename row for Members. Owner derived from `createdByMe` (the
        // backend creator is always the owner today); editor derived from
        // the team_members.role string. Anything else (member, missing) is
        // excluded.
        const editableIds = new Set<string>();
        for (const project of result.all) {
          if (createdByMeIds.has(project.project_id)) {
            editableIds.add(project.project_id);
            continue;
          }
          if (!currentUserId) continue;
          const myRole = project.team_members?.find(
            (m) => m.id === currentUserId,
          )?.role;
          const normalized = (myRole || '').trim().toLowerCase();
          if (normalized === 'owner' || normalized === 'editor') {
            editableIds.add(project.project_id);
          }
        }
        setEditableProjectIds(editableIds);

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
  }, [listProjects, currentUserId]);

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
      setCreatedByMeProjectIds(new Set());
      setEditableProjectIds(new Set());
    }
  }, [authStatus, hasInitialized, fetchProjects]);

  return (
    <ProjectsContext.Provider
      value={{
        projects,
        hasCreatedProject,
        createdByMeProjectIds,
        editableProjectIds,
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
