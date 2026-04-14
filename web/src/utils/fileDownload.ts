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
  // Strip optional data-URL prefix: "data:<mime>;base64,"
  const raw = base64.includes(',') ? base64.split(',')[1] : base64;

  // Decode Base64 to binary string
  let binaryString: string;
  try {
    binaryString = atob(raw);
  } catch {
    console.error('[fileDownload] Invalid Base64 string — cannot decode.', { fileName });
    return;
  }

  // Convert binary string to Uint8Array
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Build Blob and object URL
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);

  console.groupCollapsed(
    '%c[FileDownload] ✅ Converted to downloadable file',
    'color: #22c55e; font-weight: bold;',
  );
  console.info('  fileName  :', fileName);
  console.info('  mimeType  :', mimeType);
  console.info('  file size :', blob.size, 'bytes (' + (blob.size / 1024).toFixed(2) + ' KB)');
  console.info('  blob URL  :', url);
  console.groupEnd();

  // Trigger download via invisible anchor
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName || 'download';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // Release memory after a short delay (browser needs time to start the download)
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Returns true when `base64` is a non-empty, structurally plausible Base64 string. */
export function isValidBase64(base64: string): boolean {
  if (!base64 || typeof base64 !== 'string') return false;
  const raw = base64.includes(',') ? base64.split(',')[1] : base64;
  if (!raw || raw.length === 0) return false;
  return /^[A-Za-z0-9+/]*={0,2}$/.test(raw.trim());
}
