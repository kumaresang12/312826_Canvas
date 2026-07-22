import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import { Toast } from '@reinvention-ai/canvas-core';
import './MermaidDiagram.scss';

type MermaidTheme = 'default' | 'dark';

interface MermaidDiagramProps {
  chart: string;
  theme?: MermaidTheme;
}

const downloadData = (data: string, fileName: string, mimeType: string): void => {
  // Use Blob + createObjectURL to avoid setting a data: URL on anchor.href,
  // which could allow XSS if caller-supplied data contains HTML/script content.
  const blob = new Blob([data], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  
  // Revoke URL after a small delay to allow the download to complete before cleanup.
  setTimeout(() => URL.revokeObjectURL(blobUrl), 100);
};

export const MermaidDiagram: React.FC<MermaidDiagramProps> = ({ chart, theme = 'default' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<{
    title: string;
    message: string;
    variant: 'success' | 'error' | 'info';
  } | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [renderVersion, setRenderVersion] = useState(0);
  const [scale, setScale] = useState(1);

  const chartContent = useMemo(() => chart.trim(), [chart]);

  const renderChart = useCallback(async () => {
    if (!containerRef.current || !chartContent) {
      return;
    }

    try {
      setError(null);
      mermaid.initialize({
        startOnLoad: false,
        theme,
        securityLevel: 'strict',
        class: {
          hideEmptyMembersBox: true,
        },
      });

      const renderId = `mermaid-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const { svg, bindFunctions } = await mermaid.render(renderId, chartContent);

      // Mermaid strict mode sanitizes diagram content, but DOMPurify provides an
      // explicit XSS boundary so CodeQL taint from user-supplied `chart` stops here.
      const cleanSvg = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true },
      });
      containerRef.current.innerHTML = cleanSvg;
      bindFunctions?.(containerRef.current);
      setSvgMarkup(cleanSvg);
      setScale(1);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid Mermaid syntax.';
      setError(message);
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
      setSvgMarkup('');
    }
  }, [chartContent, theme]);

  useEffect(() => {
    void renderChart();
  }, [renderChart, renderVersion]);

  const handleCopyMermaid = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(chartContent);
      setCopyToast({
        title: 'Copied',
        message: 'Mermaid copied to clipboard',
        variant: 'success',
      });
    } catch {
      setCopyToast({
        title: 'Copy failed',
        message: 'Could not access the clipboard. Check your browser permissions.',
        variant: 'error',
      });
    }
  }, [chartContent]);

  const handleExportSvg = useCallback(() => {
    if (!svgMarkup) return;
    downloadData(svgMarkup, 'diagram.svg', 'image/svg+xml');
  }, [svgMarkup]);

  return (
    <div className="mermaid-block" data-testid="mermaid-block">
      <div className="mermaid-toolbar" role="toolbar" aria-label="Mermaid diagram actions">
        <button type="button" className="mermaid-action" onClick={() => setScale((value) => Math.max(0.4, value - 0.1))}>
          -
        </button>
        <button type="button" className="mermaid-action" onClick={() => setScale(1)}>
          100%
        </button>
        <button type="button" className="mermaid-action" onClick={() => setScale((value) => Math.min(2.5, value + 0.1))}>
          +
        </button>
        <button type="button" className="mermaid-action" onClick={handleCopyMermaid}>
          Copy Mermaid
        </button>
        <button type="button" className="mermaid-action" onClick={handleExportSvg} disabled={!svgMarkup}>
          Export SVG
        </button>
      </div>

      {error ? (
        <div className="mermaid-error" role="alert">
          <p className="mermaid-error-title">Mermaid syntax error</p>
          <p className="mermaid-error-message">{error}</p>
          <button
            type="button"
            className="mermaid-action"
            onClick={() => setRenderVersion((value) => value + 1)}
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="mermaid-viewport">
        <div
          className="mermaid-diagram"
          ref={containerRef}
          style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}
        />
      </div>

      {copyToast && (
        <Toast
          title={copyToast.title}
          message={copyToast.message}
          variant={copyToast.variant}
          onClose={() => setCopyToast(null)}
        />
      )}
    </div>
  );
};

export default MermaidDiagram;
