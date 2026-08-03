import { useCallback, useRef, useState } from 'react';
import {
  deleteCollectionFile,
  getCollectionStatus,
  matchUploadFileMetas,
  uploadKnowledgeFiles,
  type CollectionStatusResponse,
} from '../api/knowledgeCollection';
import type { StudioKnowledgeFile } from '../types/studio';
import {
  createKnowledgeFilesFromList,
  mapKnowledgeApiFileStatus,
} from '../types/studio';

export type KnowledgeCollectionMeta = {
  collectionId: string | null;
  uploadId: string | null;
  collectionStatus: string | null;
};

export type UseKnowledgeUploadOptions = {
  files: StudioKnowledgeFile[];
  onChange: (files: StudioKnowledgeFile[]) => void;
  agentId: string;
  agentName?: string;
  policyIds?: string[];
  collection: KnowledgeCollectionMeta;
  onCollectionChange: (meta: KnowledgeCollectionMeta) => void;
};

function findRemoteFile(
  file: StudioKnowledgeFile,
  statusFiles: CollectionStatusResponse['files'],
) {
  if (file.file_id) {
    const byId = statusFiles.find((f) => f.file_id === file.file_id);
    if (byId) return byId;
  }
  return statusFiles.find((f) => f.file_name === file.name);
}

/** Merge GET collection status into local knowledge file rows. */
export function applyCollectionStatusToFiles(
  files: StudioKnowledgeFile[],
  status: CollectionStatusResponse,
): StudioKnowledgeFile[] {
  return files.map((file) => {
    const remote = findRemoteFile(file, status.files);
    if (!remote) return file;
    const mapped = mapKnowledgeApiFileStatus(remote.status, remote.failure_reason);
    return {
      ...file,
      // Keep local name; status API file_name is for matching only.
      file_id: remote.file_id ?? file.file_id,
      upload_id: remote.upload_id ?? file.upload_id,
      collection_id: status.collection_id || file.collection_id,
      apiStatus: remote.status ?? file.apiStatus,
      status: mapped.status,
      errorMessage: mapped.errorMessage,
    };
  });
}

function pickUploadId(
  status: CollectionStatusResponse,
  fallback: string | null | undefined,
): string | null {
  const fromFiles = status.files.find((f) => f.upload_id)?.upload_id;
  return fromFiles ?? fallback ?? null;
}

/**
 * Knowledge upload / refresh / delete — collection APIs.
 * Refresh → GET /v1/agents/collections/{collection_id}/agents/{agent_id}/status
 */
export function useKnowledgeUpload({
  files,
  onChange,
  agentId,
  agentName,
  policyIds,
  collection,
  onCollectionChange,
}: UseKnowledgeUploadOptions) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());
  /** Keeps last known IDs so Refresh works even if parent state lags. */
  const lastCollectionIdRef = useRef<string | null>(collection.collectionId);
  const lastUploadIdRef = useRef<string | null>(collection.uploadId);

  if (collection.collectionId) lastCollectionIdRef.current = collection.collectionId;
  if (collection.uploadId) lastUploadIdRef.current = collection.uploadId;

  const processFiles = useCallback(
    async (newFiles: File[]) => {
      setValidationError(null);
      setActionError(null);
      const result = createKnowledgeFilesFromList(files, newFiles);
      setValidationError(result.error);
      if (result.error || !result.added.length) return;

      if (!agentId) {
        setActionError('Save the agent on Guardrails before uploading knowledge files.');
        return;
      }

      onChange(result.files);

      const uploadables = result.added
        .map((kf) => kf.file)
        .filter((f): f is File => Boolean(f));

      try {
        const response = await uploadKnowledgeFiles({
          files: uploadables,
          agentId,
          agentName,
          policyIds,
        });

        const filesMeta = response.files ?? [];
        let collectionId =
          response.collection_id?.trim() ||
          collection.collectionId?.trim() ||
          lastCollectionIdRef.current?.trim() ||
          null;
        let uploadId =
          response.upload_id?.trim() ||
          collection.uploadId ||
          lastUploadIdRef.current ||
          null;
        let polled = response.polled_status ?? null;

        if (collectionId) lastCollectionIdRef.current = collectionId;
        if (uploadId) lastUploadIdRef.current = uploadId;

        // If upload helper did not poll status, GET it now.
        if (!polled && collectionId && agentId.trim()) {
          try {
            polled = await getCollectionStatus(collectionId, agentId.trim());
          } catch (statusErr) {
            const msg = statusErr instanceof Error ? statusErr.message.trim() : '';
            if (msg) setActionError(msg);
          }
        }

        if (polled) {
          collectionId = polled.collection_id || collectionId;
          uploadId = pickUploadId(polled, uploadId);
          if (collectionId) lastCollectionIdRef.current = collectionId;
          if (uploadId) lastUploadIdRef.current = uploadId;
        }

        onCollectionChange({
          collectionId,
          uploadId,
          collectionStatus:
            polled?.collection_status ?? response.collection_status ?? null,
        });

        let updated = [...result.files];
        for (const { local: kf, meta } of matchUploadFileMetas(result.added, filesMeta)) {
          const idx = updated.findIndex((f) => f.id === kf.id);
          if (idx === -1) continue;
          if (!meta) {
            updated[idx] = {
              ...updated[idx],
              collection_id: collectionId ?? undefined,
              upload_id: uploadId ?? undefined,
              status: 'processing',
              errorMessage: undefined,
            };
            continue;
          }
          const mapped = mapKnowledgeApiFileStatus(meta.status, meta.failure_reason);
          updated[idx] = {
            ...updated[idx],
            size: meta.size ?? updated[idx].size,
            contentType: meta.content_type || updated[idx].contentType,
            apiStatus: meta.status ?? undefined,
            file_id: meta.file_id ?? undefined,
            upload_id: uploadId ?? undefined,
            collection_id: collectionId ?? undefined,
            status: mapped.status,
            errorMessage: mapped.errorMessage,
          };
        }

        if (polled) {
          updated = applyCollectionStatusToFiles(updated, polled);
        } else if (response.status_error) {
          setActionError(response.status_error);
        }

        onChange(updated);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message.trim() : '';
        const updated = [...result.files];
        for (const kf of result.added) {
          const idx = updated.findIndex((f) => f.id === kf.id);
          if (idx !== -1) {
            updated[idx] = {
              ...updated[idx],
              status: 'error',
              ...(errorMessage ? { errorMessage } : { errorMessage: undefined }),
            };
          }
        }
        onChange(updated);
        if (errorMessage) setActionError(errorMessage);
      }
    },
    [agentId, agentName, collection.collectionId, collection.uploadId, files, onChange, onCollectionChange, policyIds],
  );

  const refreshStatus = useCallback(async () => {
    const statusAgentId = agentId.trim();
    if (!statusAgentId) return;

    const collectionId =
      collection.collectionId?.trim() ||
      files.find((f) => f.collection_id?.trim())?.collection_id?.trim() ||
      lastCollectionIdRef.current?.trim() ||
      null;
    if (!collectionId) return;

    setIsRefreshing(true);
    setActionError(null);
    try {
      // GET /v1/agents/collections/{collection_id}/agents/{agent_id}/status
      const status = await getCollectionStatus(collectionId, statusAgentId);
      const nextUploadId = pickUploadId(
        status,
        collection.uploadId ?? lastUploadIdRef.current,
      );
      if (status.collection_id) lastCollectionIdRef.current = status.collection_id;
      if (nextUploadId) lastUploadIdRef.current = nextUploadId;
      onCollectionChange({
        collectionId: status.collection_id || collectionId,
        uploadId: nextUploadId,
        collectionStatus: status.collection_status ?? null,
      });
      onChange(applyCollectionStatusToFiles(files, status));
    } catch (err) {
      const msg = err instanceof Error ? err.message.trim() : '';
      if (msg) setActionError(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [agentId, collection.collectionId, collection.uploadId, files, onChange, onCollectionChange]);

  const removeFile = useCallback(
    async (id: string) => {
      const target = files.find((f) => f.id === id);
      if (!target || target.status === 'uploading' || deletingIds.has(id)) return;

      const collectionId = (
        target.collection_id ??
        collection.collectionId ??
        lastCollectionIdRef.current ??
        ''
      ).trim();
      const uploadId = (
        target.upload_id ??
        collection.uploadId ??
        lastUploadIdRef.current ??
        ''
      ).trim();
      const fileId = (target.file_id ?? '').trim();
      const looksServerBacked = Boolean(collectionId || uploadId || fileId);

      // DELETE /v1/agents/collections/{collection_id}/uploads/{upload_id}/files/{file_id}
      if (collectionId && uploadId && fileId) {
        setDeletingIds((prev) => new Set(prev).add(id));
        setActionError(null);
        try {
          await deleteCollectionFile(collectionId, uploadId, fileId);
        } catch (err) {
          const msg = err instanceof Error ? err.message.trim() : '';
          if (msg) setActionError(msg);
          setDeletingIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          return;
        }
        setDeletingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        onChange(files.filter((f) => f.id !== id));
        return;
      }

      if (looksServerBacked) {
        setActionError(
          'Cannot delete this file yet — missing collection identifiers. Click Refresh and try again.',
        );
        return;
      }

      // Local-only row (never reached the collection APIs).
      onChange(files.filter((f) => f.id !== id));
    },
    [
      collection.collectionId,
      collection.uploadId,
      deletingIds,
      files,
      onChange,
    ],
  );

  return {
    validationError,
    actionError,
    isRefreshing,
    deletingIds,
    processFiles,
    refreshStatus,
    removeFile,
  };
}
