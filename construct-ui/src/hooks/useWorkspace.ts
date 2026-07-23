import React, { createContext, useContext, useState, ReactNode } from 'react';
import type { WorkspaceItem } from '../api/workspaces';

interface WorkspaceContextType {
  currentWorkspace: WorkspaceItem | null;
  setCurrentWorkspace: (workspace: WorkspaceItem) => void;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

/**
 * Provider component for workspace/tenant context.
 * Wrap your app or a subtree with this to provide workspace selection state.
 */
export const WorkspaceProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentWorkspace, setCurrentWorkspace] = useState<WorkspaceItem | null>(null);

  return (
    <WorkspaceContext.Provider value={{ currentWorkspace, setCurrentWorkspace }}>
      {children}
    </WorkspaceContext.Provider>
  );
};

/**
 * Hook to access current workspace/tenant and selection setter.
 * Must be used within a WorkspaceProvider.
 * Throws an error if used outside the provider context.
 */
export const useWorkspace = (): WorkspaceContextType => {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error(
      '[useWorkspace] Hook must be used within a <WorkspaceProvider>. ' +
      'Ensure the provider wraps your component in the component tree.',
    );
  }
  return context;
};

/**
 * Optional: Hook to safely access workspace context without throwing.
 * Returns null if outside provider, otherwise returns the context value.
 */
export const useWorkspaceOptional = (): WorkspaceContextType | null => {
  return useContext(WorkspaceContext) ?? null;
};
