import React, { useRef, useState } from 'react';
import type { StudioKnowledgeFile } from '../../types/studio';
import { KNOWLEDGE_ACCEPTED_HINT, KNOWLEDGE_ACCEPTED_TYPES } from '../../types/studio';
import {
  useKnowledgeUpload,
  type KnowledgeCollectionMeta,
} from '../../hooks/useKnowledgeUpload';
import { KnowledgeFilesTable } from './KnowledgeFilesTable';
import { UploadIcon } from './StudioIcons';

export type KnowledgeUploadZoneProps = {
  files: StudioKnowledgeFile[];
  onChange: (files: StudioKnowledgeFile[]) => void;
  agentId: string;
  agentName?: string;
  policyIds?: string[];
  collection: KnowledgeCollectionMeta;
  onCollectionChange: (meta: KnowledgeCollectionMeta) => void;
};

/**
 * Drag-and-drop knowledge upload — collection upload / status refresh / delete.
 * File list uses EM-admin table columns: Name | Status | Size | Refresh | Type | Action.
 */
export const KnowledgeUploadZone: React.FC<KnowledgeUploadZoneProps> = ({
  files,
  onChange,
  agentId,
  agentName,
  policyIds,
  collection,
  onCollectionChange,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const {
    validationError,
    actionError,
    isRefreshing,
    deletingIds,
    processFiles,
    refreshStatus,
    removeFile,
  } = useKnowledgeUpload({
    files,
    onChange,
    agentId,
    agentName,
    policyIds,
    collection,
    onCollectionChange,
  });

  const addFiles = (list: File[]) => {
    if (!list.length) return;
    void processFiles(list);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
      <div
        role="button"
        tabIndex={0}
        data-testid="studio-knowledge-dropzone"
        aria-label="Upload files — click or drag and drop"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(Array.from(e.dataTransfer.files));
        }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          width: '100%',
          boxSizing: 'border-box',
          padding: '2rem 1.25rem',
          borderRadius: 12,
          border: `2px dashed ${
            dragging
              ? 'var(--color-border-brand-solid, #46afb8)'
              : 'var(--color-border-secondary, #e5e7eb)'
          }`,
          background: dragging
            ? 'var(--color-bg-brand-primary, rgba(70, 175, 184, 0.08))'
            : 'var(--color-bg-primary, #ffffff)',
          cursor: 'pointer',
          textAlign: 'center',
          outline: 'none',
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 48,
            height: 48,
            borderRadius: 10,
            border: '1px solid var(--color-border-secondary, #e5e7eb)',
            background: 'var(--color-bg-primary, #ffffff)',
            color: 'var(--color-text-secondary, #6b7280)',
          }}
        >
          <UploadIcon />
        </span>
        <p
          style={{
            margin: 0,
            fontSize: 14,
            fontWeight: 500,
            color: 'var(--color-text-primary, #1f2937)',
          }}
        >
          Drop files here or{' '}
          <strong style={{ color: 'var(--color-fg-brand-primary, #46afb8)' }}>click to upload</strong>
        </p>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-tertiary, #9ca3af)' }}>
          {KNOWLEDGE_ACCEPTED_HINT}
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={KNOWLEDGE_ACCEPTED_TYPES}
        aria-hidden
        tabIndex={-1}
        style={{ display: 'none' }}
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []));
          if (inputRef.current) inputRef.current.value = '';
        }}
      />

      {validationError || actionError ? (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--color-fg-error-primary, #ef4444)' }}>
          {validationError ?? actionError}
        </p>
      ) : null}

      <KnowledgeFilesTable
        files={files}
        deletingIds={deletingIds}
        isRefreshing={isRefreshing}
        canRefresh={Boolean(agentId && files.length > 0)}
        onRefresh={() => void refreshStatus()}
        onDelete={(id) => void removeFile(id)}
      />
    </div>
  );
};
