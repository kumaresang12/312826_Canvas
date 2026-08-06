import React from 'react';
import type { StudioKnowledgeFile } from '../../types/studio';
import { LoaderIcon, RefreshIcon } from './StudioIcons';
import {
  KnowledgeFileRow,
  knowledgeTableThStyle,
} from './KnowledgeFileRow';

export type KnowledgeFilesTableProps = {
  files: StudioKnowledgeFile[];
  deletingIds: Set<string>;
  isRefreshing: boolean;
  canRefresh?: boolean;
  onRefresh: () => void;
  onDelete: (id: string) => void;
};

/**
 * EM-admin-style knowledge files table:
 * Name | Status | Size | Refresh | Type | Action
 */
export const KnowledgeFilesTable: React.FC<KnowledgeFilesTableProps> = ({
  files,
  deletingIds,
  isRefreshing,
  canRefresh = true,
  onRefresh,
  onDelete,
}) => {
  if (files.length === 0) return null;

  const refreshDisabled = !canRefresh || isRefreshing;

  return (
    <div
      data-testid="studio-knowledge-files-table"
      style={{ display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 4,
          borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
        }}
      >
        {/* Custom pill control — keep native button to preserve exact chrome. */}
        <button
          type="button"
          data-testid="studio-knowledge-refresh"
          aria-label="Refresh"
          disabled={refreshDisabled}
          onClick={onRefresh}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            margin: 0,
            height: 36,
            padding: '0 14px',
            borderRadius: 999,
            border: '1px solid var(--color-border-secondary, #e5e7eb)',
            background: 'var(--color-bg-primary, #ffffff)',
            color: 'var(--color-text-primary, #101828)',
            font: 'inherit',
            fontSize: 13,
            fontWeight: 500,
            cursor: refreshDisabled ? 'not-allowed' : 'pointer',
            opacity: refreshDisabled ? 0.6 : 1,
          }}
        >
          {isRefreshing ? <LoaderIcon /> : <RefreshIcon />}
          Refresh
        </button>
      </div>

      <div
        style={{
          width: '100%',
          overflowX: 'auto',
          borderRadius: 12,
          border: '1px solid var(--color-border-secondary, #e5e7eb)',
          background: 'var(--color-bg-primary, #ffffff)',
        }}
      >
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            minWidth: 720,
          }}
        >
          <thead>
            <tr>
              <th scope="col" style={knowledgeTableThStyle}>
                Name
              </th>
              <th scope="col" style={knowledgeTableThStyle}>
                Status
              </th>
              <th scope="col" style={knowledgeTableThStyle}>
                Size
              </th>
              <th scope="col" style={knowledgeTableThStyle}>
                Refresh
              </th>
              <th scope="col" style={knowledgeTableThStyle}>
                Type
              </th>
              <th scope="col" style={{ ...knowledgeTableThStyle, textAlign: 'right' }}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => (
              <KnowledgeFileRow
                key={file.id}
                file={file}
                isDeleting={deletingIds.has(file.id)}
                onDelete={onDelete}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
