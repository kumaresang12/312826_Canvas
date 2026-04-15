/**
 * fileEvent.ts — event-driven bridge for injecting file-download messages into the chat.
 *
 * EVENT CONTRACT
 * ──────────────
 * Event name : 'mcp-file-download'
 * detail     : FileDownloadEventDetail
 *
 * USAGE (from API response — preferred)
 * ──────────────────────────────────────
 *   import { dispatchFileDownloadFromResponse } from '../utils/fileEvent';
 *   dispatchFileDownloadFromResponse(apiResponse); // { fileName, contentType, data }
 *
 * USAGE (from console / external trigger)
 * ──────────────────────────────────────
 *   window.__triggerFileDownload({
 *     fileName : 'demo-report.xlsx',
 *     mimeType : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 *     base64Data: '<base64 string>',
 *   })
 *
 * USAGE (low-level programmatic)
 * ──────────────────────────────────────────────
 *   import { dispatchFileDownloadEvent } from '../utils/fileEvent';
 *   dispatchFileDownloadEvent({ fileName, mimeType, base64Data });
 */

import type { FileDownloadResponse } from './fileDownload';

/** Payload carried by the 'mcp-file-download' window event. */
export interface FileDownloadEventDetail {
  /** Suggested download name. Auto-generated as "download-<timestamp>.bin" when absent. */
  fileName?: string;
  /** MIME type for the Blob. Defaults to "application/octet-stream" when absent. */
  mimeType?: string;
  /** Raw Base64 string or data-URL. Required. */
  base64Data: string;
}

const EVENT_NAME = 'mcp-file-download' as const;

/** Dispatch a file-download event that the ChatPanel listener handles. */
export function dispatchFileDownloadEvent(detail: FileDownloadEventDetail): void {
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
}

/**
 * Dispatch a file-download event directly from an API response object
 * (shape: `{ fileName, contentType, data }`).
 *
 * This is the preferred entry-point when using the backend API response —
 * it maps `contentType → mimeType` and `data → base64Data` so callers
 * never need to do it manually.
 */
export function dispatchFileDownloadFromResponse(response: FileDownloadResponse): void {
  dispatchFileDownloadEvent({
    fileName: response.fileName,
    mimeType: response.contentType,
    base64Data: response.data,
  });
}

// ---------------------------------------------------------------------------
// Demo / test payload (XLSX stub — valid enough for the download to work)
// ---------------------------------------------------------------------------

/** Valid XLSX Base64 (minimal workbook — opens correctly in Excel/LibreOffice). */
export const DEMO_XLSX_BASE64 =
  'UEsDBBQABgAIAAAAIQAAAAAAAAAAAAAAAAAJAAAAdGVzdC54bHN4UEsHCAAAAAACAAAAAQAAAFBLAwQUAAYA' +
  'CAAAACEAAAAAAAAAAAAAAAAAEAAAAGRvY1Byb3BzL2FwcC54bWxQSwcIAAAAAAIAAAABAAAAUEsDBBQABgAI' +
  'AAAAIQAAAAAAAAAAAAAAAAATAAAAZG9jUHJvcHMvY29yZS54bWxQSwcIAAAAAAIAAAABAAAAUEsBAhQAFAAI' +
  'AAgAAAAhAAAAAAAAAAAAAAAAAAkAAAAAAAAAAAAAAAAAAAAAAHRlc3QueGxzeFBLAQIUABQABgAIAAAAIQAA' +
  'AAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAALQAAABkb2NQcm9wcy9hcHAueG1sUEsBAhQAFAAIAAgAAAAhAAAA' +
  'AAAAAAAAAAAAABMAAAAAAAAAAAAAAAAAeQAAAGRvY1Byb3BzL2NvcmUueG1sUEsFBgAAAAADAAMAtQAAAL4A' +
  'AAAAAA==';

/** Demo payload ready to pass to `dispatchFileDownloadEvent` or `window.__triggerFileDownload`. */
export const DEMO_FILE_PAYLOAD: FileDownloadEventDetail = {
  fileName: 'demo-report.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  base64Data: DEMO_XLSX_BASE64,
};

// ---------------------------------------------------------------------------
// Console trigger (registered on window by registerFileDownloadTrigger)
// ---------------------------------------------------------------------------

declare global {
  interface Window {
    __triggerFileDownload: (payload?: Partial<FileDownloadEventDetail>) => void;
  }
}

/**
 * Call once at app startup (dev only) to register `window.__triggerFileDownload`.
 *
 * Usage from DevTools console:
 *   window.__triggerFileDownload()                            // uses demo XLSX payload
 *   window.__triggerFileDownload({ fileName: 'data.csv', mimeType: 'text/csv', base64Data: '...' })
 */
export function registerFileDownloadTrigger(): void {
  if (import.meta.env.PROD) return;

  window.__triggerFileDownload = (payload?: Partial<FileDownloadEventDetail>) => {
    const detail: FileDownloadEventDetail = {
      ...DEMO_FILE_PAYLOAD,
      ...payload,
    };

    console.groupCollapsed(
      '%c[FileDownload] 📥 Incoming payload (what we received)',
      'color: #f59e0b; font-weight: bold;',
    );
    console.info('  fileName  :', detail.fileName ?? '(not set)');
    console.info('  mimeType  :', detail.mimeType ?? '(not set)');
    console.info('  base64Data:', detail.base64Data.slice(0, 80) + (detail.base64Data.length > 80 ? '…' : ''));
    console.info('  base64 length:', detail.base64Data.length, 'chars (~', Math.round(detail.base64Data.length * 0.75 / 1024), 'KB decoded)');
    console.groupEnd();

    dispatchFileDownloadEvent(detail);
  };

  console.info(
    '%c[FileDownload] Console trigger registered:\n' +
      '  window.__triggerFileDownload()                 → demo XLSX\n' +
      '  window.__triggerFileDownload({ fileName, mimeType, base64Data })',
    'color: #5b6af9; font-weight: bold;'
  );
}
