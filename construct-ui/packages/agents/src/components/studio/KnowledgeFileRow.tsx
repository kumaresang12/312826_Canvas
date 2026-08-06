import React from 'react';
import type { StudioKnowledgeFile } from '../../types/studio';
import {
  formatKnowledgeBytes,
  knowledgeFileStatusLabel,
  knowledgeFileTypeLabel,
} from '../../types/studio';
import { FileTextIcon, LoaderIcon, TrashIcon } from './StudioIcons';

export const knowledgeTableThStyle: React.CSSProperties = {
  padding: '12px 16px',
  textAlign: 'left',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--color-text-secondary, #667085)',
  borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
  background: 'var(--color-bg-secondary, #f9fafb)',
  whiteSpace: 'nowrap',
};

export const knowledgeTableTdStyle: React.CSSProperties = {
  padding: '12px 16px',
  fontSize: 13,
  color: 'var(--color-text-primary, #101828)',
  borderBottom: '1px solid var(--color-border-secondary, #e5e7eb)',
  verticalAlign: 'middle',
};

export const KnowledgeDotLabel: React.FC<{
  label: string;
  tone?: 'muted' | 'error' | 'success';
}> = ({ label, tone = 'muted' }) => {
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

export type KnowledgeFileRowProps = {
  file: StudioKnowledgeFile;
  isDeleting: boolean;
  onDelete: (id: string) => void;
};

export const KnowledgeFileRow: React.FC<KnowledgeFileRowProps> = ({
  file,
  isDeleting,
  onDelete,
}) => {
  const statusLabel = knowledgeFileStatusLabel(file);
  const typeLabel = knowledgeFileTypeLabel(file);
  const statusTone =
    file.status === 'error' ? 'error' : file.status === 'success' ? 'success' : 'muted';
  const deleteDisabled = file.status === 'uploading' || isDeleting;

  return (
    <tr data-testid={`studio-knowledge-file-${file.status}`}>
      <td style={knowledgeTableTdStyle}>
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
      <td style={knowledgeTableTdStyle}>
        <KnowledgeDotLabel label={statusLabel} tone={statusTone} />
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
      <td style={knowledgeTableTdStyle}>{formatKnowledgeBytes(file.size)}</td>
      <td style={{ ...knowledgeTableTdStyle, color: 'var(--color-text-tertiary, #98a2b3)' }}>—</td>
      <td style={knowledgeTableTdStyle}>
        <KnowledgeDotLabel label={typeLabel} />
      </td>
      <td style={{ ...knowledgeTableTdStyle, textAlign: 'right' }}>
        {/* Custom icon control — keep native button to preserve exact chrome. */}
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          disabled={deleteDisabled}
          onClick={() => onDelete(file.id)}
          style={{
            display: 'inline-flex',
            margin: 0,
            padding: 6,
            border: 'none',
            borderRadius: 6,
            background: 'transparent',
            color: 'var(--color-text-secondary, #667085)',
            cursor: deleteDisabled ? 'not-allowed' : 'pointer',
            opacity: deleteDisabled ? 0.5 : 1,
          }}
        >
          {isDeleting ? <LoaderIcon /> : <TrashIcon />}
        </button>
      </td>
    </tr>
  );
};
