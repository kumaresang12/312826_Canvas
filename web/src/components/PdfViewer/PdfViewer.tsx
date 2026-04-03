import React, { useEffect, useRef } from 'react';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
// Use Vite asset import so the worker file is served correctly
// `?url` makes the import resolve to a string URL for the worker bundle
// which is compatible with Vite and other ESM bundlers.
// @ts-ignore - bundler will provide a string URL
import workerUrl from 'pdfjs-dist/build/pdf.worker.entry?url';

GlobalWorkerOptions.workerSrc = workerUrl as any;

type Props = {
  pdfUrl: string; // URL to fetch a PDF blob (e.g. backend endpoint)
  page?: number;
  scale?: number;
};

export default function PdfViewer({ pdfUrl, page = 1, scale = 1.5 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        const loadingTask = getDocument(pdfUrl);
        const pdf = await loadingTask.promise;
        if (cancelled) return;
        const p = await pdf.getPage(page);
        const viewport = p.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const context = canvas.getContext('2d');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        const renderContext = {
          canvasContext: context!,
          viewport,
        } as any;
        await p.render(renderContext).promise;
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error('PDF render error', err);
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [pdfUrl, page, scale]);

  return (
    <div style={{ width: '100%', overflow: 'auto' }}>
      <canvas ref={canvasRef} style={{ display: 'block', margin: '0 auto' }} />
    </div>
  );
}
