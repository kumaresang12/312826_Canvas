import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useState } from 'react';

/**
 * Projects Context
 *
 * Single source of truth for the saved projects list.
 * Projects are appended when the user clicks "Save" in ProjectConfigurationTabs.
 * Consumed by Sidebar to render the Projects accordion.
 */
export interface Project {
  project_id: string;
  project_name: string;
}

export interface ProjectsContextValue {
  projects: Project[];
  hasCreatedProject: boolean;
  addProject: (name: string) => void;
}

const ProjectsContext = createContext<ProjectsContextValue | undefined>(undefined);

const INITIAL_PROJECTS: Project[] = [
  { project_id: '1', project_name: 'Nexas' },
  { project_id: '2', project_name: 'British Telecom' },
  { project_id: '3', project_name: 'Learning' },
];

export const ProjectsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [hasCreatedProject, setHasCreatedProject] = useState(false);

  const addProject = useCallback((name: string) => {
    setProjects((prev) => [...prev, { project_id: Date.now().toString(), project_name: name }]);
    setHasCreatedProject(true);
  }, []);

  return (
    <ProjectsContext.Provider value={{ projects, hasCreatedProject, addProject }}>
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
