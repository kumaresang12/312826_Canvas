import React, { useState } from 'react';
import UploadPpt from '../components/PdfViewer/UploadPpt';
import PreviewFromHtml from '../components/PdfViewer/PreviewFromHtml';

const PdfJsPage: React.FC = () => {
  const [html, setHtml] = useState<string>('');

  return (
    <div style={{ padding: 24 }}>
      <h1>Server: pdf-js — Upload / Convert / Preview</h1>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 16 }}>
        <div>
          <h2>Upload PPT (server converts to PDF)</h2>
          <UploadPpt />
        </div>
        <div>
          <h2>Or convert HTML → PDF</h2>
          <textarea
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            placeholder="Paste HTML here to convert via /v1/pdf/convert"
            style={{ width: '100%', height: 200 }}
          />
          <div style={{ marginTop: 8 }}>
            <PreviewFromHtml html={html} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PdfJsPage;
