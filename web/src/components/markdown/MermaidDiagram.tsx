import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { Toast } from '@reinvention-ai/canvas-core';
import './MermaidDiagram.scss';

type MermaidTheme = 'default' | 'dark';

interface MermaidDiagramProps {
  chart: string;
  theme?: MermaidTheme;
}

const toPngDataUrl = async (svgMarkup: string): Promise<string> => {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Unable to convert Mermaid SVG to PNG.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = image.width || 1;
    canvas.height = image.height || 1;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to create canvas context for PNG export.');
    }

    context.drawImage(image, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
};

const downloadData = (data: string, fileName: string, mimeType: string): void => {
  const href =
    data.startsWith('data:') || data.startsWith('blob:')
      ? data
      : `data:${mimeType};charset=utf-8,${encodeURIComponent(data)}`;

  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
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

      // Mermaid strict mode already sanitizes diagram content; avoid a second pass
      // that can strip label nodes (foreignObject/text) and produce empty boxes.
      containerRef.current.innerHTML = svg;
      bindFunctions?.(containerRef.current);
      setSvgMarkup(svg);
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

  const handleExportPng = useCallback(async () => {
    if (!svgMarkup) return;
    const pngData = await toPngDataUrl(svgMarkup);
    downloadData(pngData, 'diagram.png', 'image/png');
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
