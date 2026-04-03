import React, { useMemo, useState } from 'react';

import '../styles/VideoPreview.scss';

export interface VideoPreviewProps {
  src: string;
  title?: string;
  className?: string;
}

function normalizeLocalVideoPath(path: string): string | null {
  const trimmed = path.trim();
  if (!trimmed) return null;

  // Keep the POC safe and deterministic: only local/static asset paths are allowed.
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('./')) return `/${trimmed.slice(2)}`;
  return null;
}

const VideoPreview: React.FC<VideoPreviewProps> = ({
  src,
  title = 'LLM Video Preview',
  className,
}) => {
  const [hasLoadError, setHasLoadError] = useState(false);
  const normalizedSrc = useMemo(() => normalizeLocalVideoPath(src), [src]);

  if (!normalizedSrc) {
    return (
      <section className={`video-preview ${className ?? ''}`.trim()} aria-live="polite">
        <div className="video-preview__message">
          <h2>Invalid video path</h2>
          <p>
            Use a local static path like <code>/sample.mp4</code>.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className={`video-preview ${className ?? ''}`.trim()} aria-label={title}>
      <header className="video-preview__header">
        <h1>{title}</h1>
        <p>Source: {normalizedSrc}</p>
      </header>
      <div className="video-preview__container">
        {hasLoadError ? (
          <div className="video-preview__message" role="alert">
            <h2>Unable to load video</h2>
            <p>
              Confirm the file exists in <code>web/public</code> and the URL is correct.
            </p>
          </div>
        ) : (
          <video
            className="video-preview__player"
            controls
            preload="metadata"
            onError={() => setHasLoadError(true)}
          >
            <source src={normalizedSrc} type="video/mp4" />
            Your browser does not support HTML video playback.
          </video>
        )}
      </div>
    </section>
  );
};

export default VideoPreview;
