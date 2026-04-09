import { useCallback, useState } from 'react';

import { useRestoreProject } from '../api/session-api';
import { useEntitySyncStore } from '../stores/useEntitySyncStore';

type RestoreProjectParams = {
  projectId: string;
  projectName?: string | null;
};

export function useProjectRestore() {
  const restoreProject = useRestoreProject();
  const markProjectUpdated = useEntitySyncStore((state) => state.markProjectUpdated);
  const [isRestoringProject, setIsRestoringProject] = useState(false);

  const restoreProjectById = useCallback(
    async ({ projectId, projectName }: RestoreProjectParams): Promise<boolean> => {
      if (isRestoringProject) return false;

      setIsRestoringProject(true);
      try {
        await restoreProject(projectId);
        markProjectUpdated({
          projectId,
          project_name: projectName?.trim() || 'Untitled',
          kind: 'updated',
        });
        return true;
      } finally {
        setIsRestoringProject(false);
      }
    },
    [isRestoringProject, markProjectUpdated, restoreProject]
  );

  return {
    isRestoringProject,
    restoreProjectById,
  };
}
