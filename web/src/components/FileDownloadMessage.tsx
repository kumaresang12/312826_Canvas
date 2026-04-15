/**
 * FileDownloadMessage — chat bubble for assistant file-download messages.
 *
 * Uses the same pptCard styling as the PPT artifact card for visual consistency.
 * Decodes Base64 data and triggers a browser download on button click.
 */

import React, { useCallback, useState } from 'react';

import downloadIcon from '../icons/download.svg';
import fileIcon from '../icons/file.svg';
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
// Helpers
// ---------------------------------------------------------------------------

/** Derive a short type label from file extension (e.g. "XLSX", "PDF"). */
function resolveFileTypeLabel(fileName: string, mimeType: string): string {
  const ext = fileName.split('.').pop()?.toUpperCase();
  if (ext && ext.length <= 5) return ext;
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
    requestAnimationFrame(() => {
      try {
        downloadBase64File(base64Data, fileName, mimeType);
        setDownloadState('done');
        setTimeout(() => setDownloadState('idle'), 3000);
      } catch {
        setDownloadState('error');
      }
    });
  }, [base64Data, fileName, mimeType, isValid]);

  const isLoading = downloadState === 'loading';

  return (
    <div className="pptCard" role="region" aria-label={`File: ${fileName}`}>
      {/* File icon — same as pptCard */}
      <img src={fileIcon} alt="" width={24} height={24} aria-hidden />

      {/* File name + type label */}
      <div className="pptCard__text">
        <div className="pptTitle" title={fileName}>{fileName}</div>
        <div className="pptSub">{typeLabel}</div>
      </div>

      {/* Download button — same as pptCard */}
      <button
        type="button"
        className={`pptCard__download${isLoading ? ' pptCard__download--loading' : ''}`}
        onClick={handleDownload}
        disabled={isLoading || !isValid}
        aria-label={
          downloadState === 'done'
            ? 'Download started'
            : downloadState === 'error'
              ? 'Download failed'
              : `Download ${fileName}`
        }
      >
        {isLoading ? (
          <div className="pptCard__download-loader">
            <div
              className="pptCard__download-spinner"
              role="status"
              aria-label="Downloading"
            />
          </div>
        ) : (
          <img src={downloadIcon} alt="" width={18} height={18} aria-hidden />
        )}
      </button>
    </div>
  );
};

export default FileDownloadMessage;

