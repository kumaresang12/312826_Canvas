import React, { useEffect, useState } from 'react';
import { getConfig } from '../../config/runtime';
import PdfViewer from './PdfViewer';

const API_BASE = getConfig('VITE_API_BASE_URL') ?? '';

type Props = {
  html: string;
};

export default function PreviewFromHtml({ html }: Props) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only convert when user explicitly clicks the button
  const handleConvert = async () => {
    setError(null);
    if (!html || html.trim().length === 0) {
      setError('Please provide HTML to convert');
      return;
    }
    setLoading(true);
    let revoked = false;
    try {
      const resp = await fetch(`${API_BASE}/v1/pdf/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html }),
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => resp.statusText);
        throw new Error(`Convert failed (${resp.status}): ${text}`);
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      if (!revoked) setPdfUrl(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      // eslint-disable-next-line no-console
      console.error('PDF convert error', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  return (
    <div>
      <div style={{ marginTop: 8 }}>
        <button onClick={handleConvert} disabled={loading}>
          {loading ? 'Generating PDF…' : 'Convert HTML to PDF'}
        </button>
      </div>
      {error && <div style={{ color: 'red', marginTop: 8 }}>{error}</div>}
      <div style={{ marginTop: 12 }}>
        {pdfUrl ? <PdfViewer pdfUrl={pdfUrl} /> : <div>No PDF</div>}
      </div>
    </div>
  );
}
