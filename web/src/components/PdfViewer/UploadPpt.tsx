import React, { useState } from 'react';
import { getConfig } from '../../config/runtime';
import PdfViewer from './PdfViewer';

const API_BASE = getConfig('VITE_API_BASE_URL') ?? '';

export default function UploadPpt() {
  const [file, setFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    if (!file) return;
    setLoading(true);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    try {
      const resp = await fetch(`${API_BASE}/v1/pdf/upload`, {
        method: 'POST',
        body: form,
      });
      if (!resp.ok) {
        const detail = await resp.text().catch(() => resp.statusText);
        throw new Error(`Upload failed (${resp.status}): ${detail}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      setPdfUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      // eslint-disable-next-line no-console
      console.error('Upload error', err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <label style={{ display: 'block', marginBottom: 8 }}>
        Choose presentation (.ppt/.pptx/.odp)
      </label>
      <input
        type="file"
        accept=".ppt,.pptx,.odp"
        onChange={(e) => setFile(e.target.files ? e.target.files[0] : null)}
      />
      <div style={{ marginTop: 8 }}>
        <button onClick={upload} disabled={!file || loading}>
          {loading ? 'Uploading…' : 'Upload & Convert'}
        </button>
      </div>
      {error && (
        <div style={{ marginTop: 8, color: 'red', fontSize: 13 }}>
          {error}
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        {pdfUrl && <PdfViewer pdfUrl={pdfUrl} />}
      </div>
    </div>
  );
}
