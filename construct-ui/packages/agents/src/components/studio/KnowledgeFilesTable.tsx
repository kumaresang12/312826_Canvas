import React from 'react';
import type { StudioKnowledgeFile } from '../../types/studio';
import {
  formatKnowledgeBytes,
  knowledgeFileStatusLabel,
  knowledgeFileTypeLabel,
} from '../../types/studio';
import {
  FileTextIcon,
  LoaderIcon,
  RefreshIcon,
  TrashIcon,
} from './StudioIcons';

export type KnowledgeFilesTableProps = {
  files: StudioKnowledgeFile[];
  deletingIds: Set<string>;
  isRefreshing: boolean;
  canRefresh?: boolean;
  onRefresh: () => void;
  onDelete: (id: string) => void;
};

const thStyle: React.CSSProperties = {
  padding: '12px 16px',
  textAlign: 'left',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--color-text-secondary, #667085)',
  borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-secondary, #f9fafb)',
  whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: '12px 16px',
  fontSize: 13,
  color: 'var(--color-text-primary, #101828)',
  borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
  verticalAlign: 'middle',
};

const DotLabel: React.FC<{ label: string; tone?: 'muted' | 'error' | 'success' }> = ({
  label,
  tone = 'muted',
}) => {
  const color =
    tone === 'error'
      ? 'var(--color-fg-error-primary, #d92d20)'
      : tone === 'success'
        ? 'var(--color-fg-success-primary, #079455)'
        : 'var(--color-text-tertiary, #98a2b3)';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color }}>
      <span
        aria-hidden
        style={{
          width: 6,
          height: 6,
          borderRadius: 999,
          background: 'currentColor',
          flexShrink: 0,
        }}
      />
      <span style={{ color: 'var(--color-text-primary, #101828)' }}>{label}</span>
    </span>
  );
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
              <th scope="col" style={thStyle}>
                Name
              </th>
              <th scope="col" style={thStyle}>
                Status
              </th>
              <th scope="col" style={thStyle}>
                Size
              </th>
              <th scope="col" style={thStyle}>
                Refresh
              </th>
              <th scope="col" style={thStyle}>
                Type
              </th>
              <th scope="col" style={{ ...thStyle, textAlign: 'right' }}>
                Action
              </th>
            </tr>
          </thead>
          <tbody>
            {files.map((file) => {
              const statusLabel = knowledgeFileStatusLabel(file);
              const typeLabel = knowledgeFileTypeLabel(file);
              const statusTone =
                file.status === 'error'
                  ? 'error'
                  : file.status === 'success'
                    ? 'success'
                    : 'muted';

              return (
                <tr key={file.id} data-testid={`studio-knowledge-file-${file.status}`}>
                  <td style={tdStyle}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 10,
                        minWidth: 0,
                        maxWidth: 280,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          color: 'var(--color-text-secondary, #667085)',
                          flexShrink: 0,
                        }}
                      >
                        {file.status === 'uploading' || file.status === 'processing' ? (
                          <LoaderIcon />
                        ) : (
                          <FileTextIcon />
                        )}
                      </span>
                      <span
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontWeight: 500,
                        }}
                        title={file.name}
                      >
                        {file.name}
                      </span>
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <DotLabel label={statusLabel} tone={statusTone} />
                    {file.status === 'error' && file.errorMessage ? (
                      <span
                        style={{
                          display: 'block',
                          marginTop: 4,
                          fontSize: 11,
                          color: 'var(--color-fg-error-primary, #d92d20)',
                          maxWidth: 220,
                        }}
                        title={file.errorMessage}
                      >
                        {file.errorMessage}
                      </span>
                    ) : null}
                  </td>
                  <td style={tdStyle}>{formatKnowledgeBytes(file.size)}</td>
                  <td style={{ ...tdStyle, color: 'var(--color-text-tertiary, #98a2b3)' }}>—</td>
                  <td style={tdStyle}>
                    <DotLabel label={typeLabel} />
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      disabled={
                        file.status === 'uploading' || deletingIds.has(file.id)
                      }
                      onClick={() => onDelete(file.id)}
                      style={{
                        display: 'inline-flex',
                        margin: 0,
                        padding: 6,
                        border: 'none',
                        borderRadius: 6,
                        background: 'transparent',
                        color: 'var(--color-text-secondary, #667085)',
                        cursor:
                          file.status === 'uploading' || deletingIds.has(file.id)
                            ? 'not-allowed'
                            : 'pointer',
                        opacity:
                          file.status === 'uploading' || deletingIds.has(file.id)
                            ? 0.5
                            : 1,
                      }}
                    >
                      {deletingIds.has(file.id) ? <LoaderIcon /> : <TrashIcon />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
