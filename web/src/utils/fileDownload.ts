/**
 * fileDownload.ts — reusable Base64 → browser download utility.
 *
 * Works for any file type (xlsx, pdf, csv, png, …).
 * No external libraries required.
 */

/**
 * Trigger a browser download from a Base64 string.
 *
 * @param base64   - Raw Base64 string OR a data-URL ("data:<mime>;base64,<data>")
 * @param fileName - Suggested download file name (e.g. "report.xlsx")
 * @param mimeType - MIME type for the Blob (e.g. "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
 */
export function downloadBase64File(
  base64: string,
  fileName: string,
  mimeType: string
): void {
  if (!base64) {
    console.error('[fileDownload] ❌ Empty Base64 string');
    return;
  }

  try {
    // Clean base64 (remove whitespace/newlines if any)
    const cleanedBase64 = base64.replace(/\s/g, '');

    // If already data URL → use directly
    const href = cleanedBase64.startsWith('data:')
      ? cleanedBase64
      : `data:${mimeType};base64,${cleanedBase64}`;

    // Debug logs
    console.groupCollapsed(
      '%c[FileDownload] 🚀 Preparing download',
      'color: #3b82f6; font-weight: bold;'
    );
    console.info('fileName  :', fileName);
    console.info('mimeType  :', mimeType);
    console.info('base64 len:', cleanedBase64.length);
    console.groupEnd();

    // Create anchor
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = fileName || 'download';
    anchor.style.display = 'none';

    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

  } catch (err) {
    console.error('[fileDownload] ❌ Download failed', err);
  }
}

/**
 * Response shape returned by the API for Base64-encoded file downloads.
 */
export interface FileDownloadResponse {
  fileName: string;
  contentType: string;
  data: string;
}

/**
 * Trigger a browser download directly from a {@link FileDownloadResponse} object.
 *
 * @param response - The API response containing `fileName`, `contentType`, and Base64 `data`.
 */
export function downloadFileFromResponse(response: FileDownloadResponse): void {
  if (!response) {
    console.error('[fileDownload] ❌ Invalid response');
    return;
  }

  downloadBase64File(
    response.data,
    response.fileName,
    response.contentType
  );
}

/** Returns true when `base64` is a non-empty, structurally plausible Base64 string. */
export function isValidBase64(base64: string): boolean {
  if (!base64 || typeof base64 !== 'string') return false;

  const raw = base64.includes(',') ? base64.split(',')[1] : base64;

  if (!raw || raw.length === 0) return false;

  return /^[A-Za-z0-9+/]*={0,2}$/.test(raw.trim());
}