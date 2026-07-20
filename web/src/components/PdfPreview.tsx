import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { parseAndThrowApiError } from '../errors';

// Resolve worker through Vite so deployed base paths are handled correctly.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
  objectKey?: string;
  src?: string;
  title: string;
}

const PdfPreview: React.FC<PdfPreviewProps> = ({ src, title }) => {
  const { t } = useTranslation('common');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  // Load the PDF document
  useEffect(() => {
    if (!src) {
      setErrorMessage(t('filePreview?.pdfSourceMissing'));
      setIsLoading(false);
      return;
    }

    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const response = await fetch(src, { credentials: 'include' });
        if (!response.ok) {
          await parseAndThrowApiError(response);
        }
        const arrayBuffer = await response.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
        const doc = await loadingTask.promise;
        if (cancelled) { void doc.destroy(); return; }

        setPdfDoc(doc);
        setTotalPages(doc.numPages);
        setCurrentPage(1);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : t('filePreview?.pdfLoadError'));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
      void loadingTask?.promise.catch(() => undefined);
    };
  }, [src]);

  // Render the current page onto the canvas
  const renderPage = useCallback(
    async (pageNum: number) => {
      if (!pdfDoc || !canvasRef.current || !containerRef.current) return;

      // Cancel any in-progress render
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }

      try {
        const page = await pdfDoc.getPage(pageNum);
        const containerWidth = containerRef.current.clientWidth || 800;
        const containerHeight = containerRef.current.clientHeight || 600;
        const unscaledViewport = page.getViewport({ scale: 1 });
        // Scale to fit both dimensions, preserving aspect ratio (no scroll)
        const scaleByWidth = containerWidth / unscaledViewport.width;
        const scaleByHeight = containerHeight / unscaledViewport.height;
        const scale = Math.min(scaleByWidth, scaleByHeight);
        const viewport = page.getViewport({ scale });

        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const renderTask = page.render({ canvasContext: context, viewport, canvas: canvas });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
        renderTaskRef.current = null;
      } catch (err) {
        // Ignore cancellation errors
        if ((err as { name?: string }).name !== 'RenderingCancelledException') {
          console.error('PDF render error', err);
        }
      }
    },
    [pdfDoc],
  );

  useEffect(() => {
    if (pdfDoc) void renderPage(currentPage);
  }, [pdfDoc, currentPage, renderPage]);

  // Re-render whenever the container changes size (covers fullscreen enter/exit
  // and window resize). Without this the first page keeps the pre-fullscreen
  // canvas dimensions until the user navigates away and back.
  useEffect(() => {
    if (!containerRef.current || !pdfDoc) return;

    const observer = new ResizeObserver(() => {
      void renderPage(currentPage);
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [pdfDoc, currentPage, renderPage]);

  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
        {t('filePreview?.pdfLoading')}
      </div>
    );
  }

  if (errorMessage || !pdfDoc) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
        <div>
          <p className="font-medium text-[var(--color-text-primary)]">{t('filePreview?.pdfUnavailable')}</p>
          <p className="mt-2">{errorMessage || t('filePreview?.pdfOpenFromDownload', { title })}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--color-bg-white)]">
      {/* Canvas area */}
      <div ref={containerRef} className="flex-1 overflow-hidden bg-gray-100 flex items-center justify-center p-4">
        <canvas ref={canvasRef} className="block shadow-md max-h-full max-w-full" />
      </div>

      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 border-t border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-2">
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="flex items-center gap-1 rounded px-3 py-1 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40"
            aria-label={t('pagination?.previousPage')}
          >
            <LuChevronLeft className="h-4 w-4" />
            {t('pagination?.previous')}
          </button>
          <span className="text-sm text-[var(--color-text-secondary)]">
            {t('pagination?.page', { n: `${currentPage} / ${totalPages}` })}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage >= totalPages}
            className="flex items-center gap-1 rounded px-3 py-1 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40"
            aria-label={t('pagination?.nextPage')}
          >
            {t('pagination?.next')}
            <LuChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default PdfPreview;