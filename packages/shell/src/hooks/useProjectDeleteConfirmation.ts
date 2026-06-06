import { useCallback, useState } from 'react';

export interface ProjectDeleteTarget {
  projectId: string;
  projectName?: string | null;
}

export function useProjectDeleteConfirmation(
  onConfirmDelete: (target: ProjectDeleteTarget) => Promise<void>
) {
  const [deleteTarget, setDeleteTarget] = useState<ProjectDeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const requestDeleteConfirmation = useCallback((target: ProjectDeleteTarget) => {
    setDeleteTarget(target);
  }, []);

  const closeDeleteConfirmation = useCallback(() => {
    if (isDeleting) return;
    setDeleteTarget(null);
  }, [isDeleting]);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget || isDeleting) return;

    setIsDeleting(true);
    try {
      await onConfirmDelete(deleteTarget);
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, isDeleting, onConfirmDelete]);

  return {
    deleteTarget,
    isDeleteDialogOpen: deleteTarget != null,
    isDeleting,
    requestDeleteConfirmation,
    closeDeleteConfirmation,
    confirmDelete,
  };
}