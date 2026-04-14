/**
 * FileDownloadMessage — chat bubble for assistant file-download messages.
 *
 * Displays a card with file icon, file name, and a download button.
 * On click, Base64 data is decoded and saved locally via an invisible anchor.
 *
 * Works for any file type (xlsx, pdf, csv, png, …).
 */

import React, { useCallback, useState } from 'react';

import { downloadBase64File, isValidBase64 } from '../utils/fileDownload';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface FileDownloadMessageProps {
  fileName: string;
  base64Data: string;
  mimeType: string;
}

// ---------------------------------------------------------------------------
// Small inline SVG icons (no external dependencies)
// ---------------------------------------------------------------------------

const FileIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <rect x="3" y="2" width="14" height="18" rx="2" fill="#1D6F42" />
    <rect x="7" y="7" width="6" height="1.5" rx="0.75" fill="white" fillOpacity="0.8" />
    <rect x="7" y="10.5" width="6" height="1.5" rx="0.75" fill="white" fillOpacity="0.8" />
    <rect x="7" y="14" width="4" height="1.5" rx="0.75" fill="white" fillOpacity="0.8" />
    <path d="M17 2l4 4h-4V2z" fill="#145A32" />
  </svg>
);

const DownloadIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M8 1v8M5 6l3 3 3-3M2 11v2a1 1 0 001 1h10a1 1 0 001-1v-2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CheckIcon: React.FC = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path
      d="M3 8l3.5 3.5L13 5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Derive a human-readable type label from mimeType or file extension. */
function resolveFileTypeLabel(fileName: string, mimeType: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext) return ext;
  const mimeMap: Record<string, string> = {
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
    'application/vnd.ms-excel': 'XLS',
    'application/pdf': 'PDF',
    'text/csv': 'CSV',
    'text/plain': 'TXT',
    'application/json': 'JSON',
    'image/png': 'PNG',
    'image/jpeg': 'JPG',
    'application/zip': 'ZIP',
  };
  return mimeMap[mimeType] ?? 'FILE';
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

type DownloadState = 'idle' | 'loading' | 'done' | 'error';

export const FileDownloadMessage: React.FC<FileDownloadMessageProps> = ({
  fileName,
  base64Data,
  mimeType,
}) => {
  const [downloadState, setDownloadState] = useState<DownloadState>('idle');

  const isValid = isValidBase64(base64Data);
  const typeLabel = resolveFileTypeLabel(fileName, mimeType);

  const handleDownload = useCallback(() => {
    if (!isValid) {
      setDownloadState('error');
      return;
    }
    setDownloadState('loading');
    // Use rAF so the loading state renders before the (potentially heavy) decode
    requestAnimationFrame(() => {
      try {
        downloadBase64File(base64Data, fileName, mimeType);
        setDownloadState('done');
        // Reset back to idle after 3 s
        setTimeout(() => setDownloadState('idle'), 3000);
      } catch {
        setDownloadState('error');
      }
    });
  }, [base64Data, fileName, mimeType, isValid]);

  return (
    <div className="file-download-message" role="region" aria-label={`File: ${fileName}`}>
      {/* File icon */}
      <div className="file-download-message__icon">
        <FileIcon />
      </div>

      {/* File info */}
      <div className="file-download-message__info">
        <span className="file-download-message__name" title={fileName}>
          {fileName}
        </span>
        <span className="file-download-message__type">{typeLabel}</span>
      </div>

      {/* Download button */}
      <button
        type="button"
        className={[
          'file-download-message__btn',
          downloadState === 'loading' && 'file-download-message__btn--loading',
          downloadState === 'done' && 'file-download-message__btn--done',
          downloadState === 'error' && 'file-download-message__btn--error',
          !isValid && 'file-download-message__btn--disabled',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={handleDownload}
        disabled={downloadState === 'loading' || !isValid}
        aria-label={
          downloadState === 'done'
            ? 'Download started'
            : downloadState === 'error'
              ? 'Download failed'
              : `Download ${fileName}`
        }
      >
        {downloadState === 'loading' && (
          <span className="file-download-message__spinner" role="status" aria-label="Preparing download" />
        )}
        {downloadState === 'done' && (
          <>
            <CheckIcon />
            <span className="file-download-message__btn-label">Downloaded</span>
          </>
        )}
        {downloadState === 'error' && (
          <span className="file-download-message__btn-label">Failed</span>
        )}
        {downloadState === 'idle' && (
          <>
            <DownloadIcon />
            <span className="file-download-message__btn-label">Download</span>
          </>
        )}
      </button>

      {/* Invalid base64 warning */}
      {!isValid && (
        <p className="file-download-message__warning" role="alert">
          File data is unavailable or corrupted.
        </p>
      )}
    </div>
  );
};

export default FileDownloadMessage;
