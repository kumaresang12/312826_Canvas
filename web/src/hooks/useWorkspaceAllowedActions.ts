import { useEffect, useState } from 'react';
import { getAllowedActionsForWorkspace, subscribeToWorkspaceAccess } from '../workspace/workspaceAccess';

/**
 * Hook to get the currently allowed workspace-level actions.
 * Subscribes to workspace changes and returns the set of allowed actions.
 * 
 * These actions come from the Control Plane scope.construct and represent
 * what the user is allowed to do at the workspace level (regardless of project).
 * 
 * For example, if the user doesn't have 'project.session.create' scope,
 * they can't create sessions even if the project permissions allow it.
 * 
 * @returns Set of action names enabled by the user's workspace scope
 */
export function useWorkspaceAllowedActions(): Set<string> {
  const [allowedActions, setAllowedActions] = useState<Set<string>>(() =>
    getAllowedActionsForWorkspace(),
  );

  useEffect(() => {
    // Get initial state
    setAllowedActions(getAllowedActionsForWorkspace());

    // Subscribe to changes
    const unsubscribe = subscribeToWorkspaceAccess(() => {
      setAllowedActions(getAllowedActionsForWorkspace());
    });

    return unsubscribe;
  }, []);

  return allowedActions;
}
