import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';

import '../styles/VideoPreview.scss';

export interface PptPreviewProps {
  src: string;
  title?: string;
  className?: string;
}

// Web-renderable image MIME types keyed by file extension.
// JSZip does NOT set blob.type, so we derive it from the filename.
const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  bmp: 'image/bmp',
};

function mimeFromFilename(name: string): string | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? null;
}

interface Slide {
  index: number;   // 1-based display number
  url: string;
  name: string;
}

const PptPreview: React.FC<PptPreviewProps> = ({ src, title = 'PPT Preview', className }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]);
  // Keep track of object URLs to revoke on cleanup
  const urlsRef = useRef<string[]>([]);

  // Accept any URL that Vite serves (absolute path, with query string like ?t=...)
  const fetchSrc = useMemo(() => {
    const trimmed = src?.trim() ?? '';
    return trimmed.length > 0 ? trimmed : null;
  }, [src]);

  useEffect(() => {
    if (!fetchSrc) return;
    let cancelled = false;

    // Revoke any previous object URLs
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];

    setLoading(true);
    setError(null);
    setSlides([]);

    (async () => {
      try {
        const resp = await fetch(fetchSrc);
        if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching PPTX`);
        const arrayBuffer = await resp.arrayBuffer();

        const zip = await JSZip.loadAsync(arrayBuffer);

        // Collect ppt/media/* files in sorted order
        const mediaPaths = Object.keys(zip.files)
          .filter((p) => p.startsWith('ppt/media/') && !zip.files[p].dir)
          .sort();

        const extracted: Slide[] = [];
        let slideIndex = 1;

        for (const filePath of mediaPaths) {
          const mime = mimeFromFilename(filePath);
          if (!mime) continue; // skip WMF, EMF, or other non-browser formats

          const file = zip.files[filePath];
          const uint8 = await file.async('uint8array');
          const blob = new Blob([uint8], { type: mime });
          const url = URL.createObjectURL(blob);
          urlsRef.current.push(url);
          extracted.push({ index: slideIndex++, url, name: filePath });
        }

        if (!cancelled) {
          if (extracted.length === 0) {
            setError(
              `No browser-renderable images found in ppt/media/. ` +
              `Found ${mediaPaths.length} media file(s) but none are PNG/JPG/GIF/SVG/WebP. ` +
              `Types found: ${[...new Set(mediaPaths.map((p) => p.split('.').pop()))].join(', ')}`
            );
          } else {
            setSlides(extracted);
          }
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn('[PptPreview] load error', err);
          setError(msg);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchSrc]);

  // Final cleanup when component unmounts
  useEffect(() => {
    return () => {
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  if (!fetchSrc) {
    return (
      <section className={`video-preview ${className ?? ''}`.trim()} aria-live="polite">
        <div className="video-preview__message">
          <h2>Invalid PPT path</h2>
          <p>Provide a valid local path like <code>/check_ppt.pptx</code>.</p>
        </div>
      </section>
    );
  }

  return (
    <section className={`video-preview ${className ?? ''}`.trim()} aria-label={title}>
      <header className="video-preview__header" style={{ padding: '8px 12px', flexShrink: 0 }}>
        <h1 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{title}</h1>
        {!loading && !error && (
          <span style={{ fontSize: 11, color: '#888' }}>{slides.length} slide{slides.length !== 1 ? 's' : ''} — scroll to browse</span>
        )}
      </header>
      <div
        className="video-preview__container"
        style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column', padding: '8px 12px', gap: 12 }}
      >
        {loading ? (
          <div className="video-preview__message">
            <h2>Loading PPT…</h2>
            <p>Extracting slide images from PPTX archive</p>
          </div>
        ) : error ? (
          <div className="video-preview__message" role="alert">
            <h2>Unable to render PPT</h2>
            <p style={{ fontSize: 12, wordBreak: 'break-word' }}>{error}</p>
          </div>
        ) : (
          slides.map((slide) => (
            <div
              key={slide.url}
              style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}
            >
              <img
                src={slide.url}
                alt={`Slide ${slide.index}`}
                loading="lazy"
                style={{ width: '100%', borderRadius: 6, boxShadow: '0 1px 4px rgba(0,0,0,0.15)', display: 'block' }}
              />
              <span style={{ fontSize: 11, color: '#999', textAlign: 'center' }}>
                {slide.index} / {slides.length}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
};

export default PptPreview;
