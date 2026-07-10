import { useState, useCallback } from 'react';

/**
 * Generic delete confirmation state machine.
 * 
 * Usage:
 * ```tsx
 * const { target, isOpen, isDeleting, requestConfirmation, cancel, confirm } = 
 *   useDeleteConfirmation(async (item) => {
 *     await deleteItem(item.id);
 *   });
 * 
 * // In context menu:
 * onDelete={() => requestConfirmation({ id: item.id, title: item.name })}
 * 
 * // Render modal:
 * <ConfirmModal
 *   isOpen={isOpen}
 *   title="Delete item?"
 *   description={`Are you sure you want to delete "${target?.title}"?`}
 *   isLoading={isDeleting}
 *   onConfirm={confirm}
 *   onCancel={cancel}
 * />
 * ```
 */
export interface DeleteTarget {
  id: string;
  title?: string;
}

export interface UseDeleteConfirmationResult<T extends DeleteTarget> {
  /** The item pending deletion (null if no confirmation in progress) */
  target: T | null;
  /** Whether the confirmation modal should be shown */
  isOpen: boolean;
  /** Whether the delete operation is currently in progress */
  isDeleting: boolean;
  /** Request confirmation to delete an item — opens the modal */
  requestConfirmation: (target: T) => void;
  /** Cancel the delete — closes the modal (disabled while deleting) */
  cancel: () => void;
  /** Confirm and execute the delete */
  confirm: () => Promise<void>;
}

/**
 * Hook to manage delete confirmation flow.
 * 
 * @param onConfirm - Async function called when user confirms deletion
 * @param onSuccess - Optional callback after successful deletion
 * @param onError - Optional callback if deletion fails
 */
export function useDeleteConfirmation<T extends DeleteTarget>(
  onConfirm: (target: T) => Promise<void>,
  options?: {
    onSuccess?: (target: T) => void;
    onError?: (target: T, error: unknown) => void;
  }
): UseDeleteConfirmationResult<T> {
  const [target, setTarget] = useState<T | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const requestConfirmation = useCallback((t: T) => {
    setTarget(t);
  }, []);

  const cancel = useCallback(() => {
    // Don't allow cancellation while deletion is in progress
    if (isDeleting) return;
    setTarget(null);
  }, [isDeleting]);

  const confirm = useCallback(async () => {
    if (!target || isDeleting) return;

    setIsDeleting(true);
    try {
      await onConfirm(target);
      options?.onSuccess?.(target);
      setTarget(null);
    } catch (error) {
      options?.onError?.(target, error);
      // Keep modal open on error so user can retry or cancel
    } finally {
      setIsDeleting(false);
    }
  }, [target, isDeleting, onConfirm, options]);

  return {
    target,
    isOpen: target !== null,
    isDeleting,
    requestConfirmation,
    cancel,
    confirm,
  };
}
