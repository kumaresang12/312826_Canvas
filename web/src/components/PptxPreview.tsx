import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import { init } from 'pptx-preview';

import { getHelpAssetStreamArrayBuffer } from '../api/help-assets-api';

interface PptxPreviewProps {
  objectKey?: string;
  src: string;
  title: string;
}

const MIN_VIEWPORT_WIDTH = 320;
const MIN_VIEWPORT_HEIGHT = 240;
const DEFAULT_PRESENTATION_ASPECT_RATIO = 16 / 9;

const removeLayoutPlaceholderText = (container: HTMLDivElement) => {
  container.querySelectorAll('.slide-layout-wrapper .text-wrapper').forEach((element) => {
    element.remove();
  });
};

const POWERPOINT_PLACEHOLDER_TEXT_PATTERN =
  /(first level \(bullet 20pt\)|second level \(bullet 20pt\)|third level \(bullet 20pt\)|fourth level \(bullet 18pt\)|fifth level \(bullet 18pt\)|sixth level \(copy 16pt\)|seventh level \(small copy 12pt\)|eighth level \(descriptor 10pt\)|ninth level \(footer 8pt\))/i;

const POWERPOINT_TEMPLATE_TEXT_PATTERN =
  /^(place (headline|title|subtitle|text|content) here(?: \(\d+pt, min \d+pt\))?|click to add (title|subtitle|text|content))$/i;

const removeTemplatePlaceholderText = (container: HTMLDivElement) => {
  container
    .querySelectorAll('.slide-master-wrapper .text-wrapper, .slide-layout-wrapper .text-wrapper')
    .forEach((element) => {
      const normalizedText = element.textContent?.replace(/\s+/g, ' ').trim();
      if (!normalizedText) {
        return;
      }

      if (POWERPOINT_TEMPLATE_TEXT_PATTERN.test(normalizedText)) {
        element.remove();
      }
    });
};

const removePowerPointSamplePlaceholderText = (container: HTMLDivElement) => {
  container.querySelectorAll('.text-wrapper').forEach((element) => {
    const normalizedText = element.textContent?.replace(/\s+/g, ' ').trim();
    if (!normalizedText) {
      return;
    }

    if (POWERPOINT_PLACEHOLDER_TEXT_PATTERN.test(normalizedText)) {
      element.remove();
    }
  });
};

const cleanupRenderedSlide = (container: HTMLDivElement) => {
  removeLayoutPlaceholderText(container);
  removeTemplatePlaceholderText(container);
  removePowerPointSamplePlaceholderText(container);
};

const getViewportSize = (container: HTMLDivElement) => ({
  width: Math.max(container.clientWidth, MIN_VIEWPORT_WIDTH),
  height: Math.max(container.clientHeight, MIN_VIEWPORT_HEIGHT),
});

const getRenderedSlideAspectRatio = (container: HTMLDivElement) => {
  const slideElement = container.querySelector('.pptx-preview-slide-wrapper') as HTMLDivElement | null;
  if (!slideElement) {
    return DEFAULT_PRESENTATION_ASPECT_RATIO;
  }

  const { width, height } = slideElement.getBoundingClientRect();
  if (!width || !height) {
    return DEFAULT_PRESENTATION_ASPECT_RATIO;
  }

  return width / height;
};

const sanitizePptxForPreview = async (fileBuffer: ArrayBuffer): Promise<ArrayBuffer> => {
  const zip = await JSZip.loadAsync(fileBuffer);
  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  let mutated = false;

  for (const slidePath of Object.keys(zip.files)) {
    if (!/^ppt\/slides\/slide\d+\.xml$/i.test(slidePath)) {
      continue;
    }

    const slideFile = zip.file(slidePath);
    if (!slideFile) {
      continue;
    }

    const slideName = slidePath.split('/').pop();
    if (!slideName) {
      continue;
    }

    const relsPath = `ppt/slides/_rels/${slideName}.rels`;
    const relsFile = zip.file(relsPath);
    if (!relsFile) {
      continue;
    }

    const [slideXml, relsXml] = await Promise.all([slideFile.async('text'), relsFile.async('text')]);
    const slideDoc = parser.parseFromString(slideXml, 'application/xml');
    const relsDoc = parser.parseFromString(relsXml, 'application/xml');
    const relIds = new Set(
      Array.from(relsDoc.getElementsByTagNameNS('*', 'Relationship'))
        .map((relationship) => relationship.getAttribute('Id'))
        .filter((id): id is string => Boolean(id))
    );

    const brokenPictures = Array.from(slideDoc.getElementsByTagNameNS('*', 'pic')).filter((picture) => {
      const blip = picture.getElementsByTagNameNS('*', 'blip')[0];
      if (!blip) {
        return false;
      }

      const embedId = blip.getAttribute('r:embed') || blip.getAttribute('embed');
      return Boolean(embedId) && !relIds.has(embedId);
    });

    if (brokenPictures.length === 0) {
      continue;
    }

    brokenPictures.forEach((picture) => picture.parentNode?.removeChild(picture));
    zip.file(slidePath, serializer.serializeToString(slideDoc));
    mutated = true;
  }

  if (!mutated) {
    return fileBuffer;
  }

  return zip.generateAsync({ type: 'arraybuffer' });
};

const PptxPreview: React.FC<PptxPreviewProps> = ({ objectKey, src, title }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let isCancelled = false;
    let previewer: { preview(file: ArrayBuffer): Promise<unknown>; destroy(): void } | null = null;
    let cleanupObserver: MutationObserver | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const destroyPreview = () => {
      cleanupObserver?.disconnect();
      cleanupObserver = null;
      previewer?.destroy();
      previewer = null;
      container.innerHTML = '';
    };

    const renderPresentation = async (fileBuffer: ArrayBuffer, width: number, height: number) => {
      destroyPreview();

      previewer = init(container, {
        width,
        height,
        mode: 'slide',
      });

      cleanupObserver = new MutationObserver(() => {
        cleanupRenderedSlide(container);
      });
      cleanupObserver.observe(container, {
        childList: true,
        subtree: true,
      });

      await previewer.preview(fileBuffer);
      cleanupRenderedSlide(container);

      return getRenderedSlideAspectRatio(container);
    };

    const loadPresentation = async () => {
      setStatus('loading');
      setErrorMessage('');
      destroyPreview();

      try {
        const fileBuffer = objectKey
          ? await getHelpAssetStreamArrayBuffer(objectKey)
          : await fetch(src).then(async (response) => {
              if (!response.ok) {
                throw new Error(`HTTP error ${response.status}`);
              }

              return response.arrayBuffer();
            });
        const sanitizedFileBuffer = await sanitizePptxForPreview(fileBuffer);

        if (isCancelled) {
          return;
        }

        const initialViewport = getViewportSize(container);
        const initialAspectRatio = await renderPresentation(
          sanitizedFileBuffer,
          initialViewport.width,
          initialViewport.height
        );

        if (isCancelled) {
          return;
        }

        const fittedWidth = Math.max(
          MIN_VIEWPORT_WIDTH,
          Math.min(initialViewport.width, Math.floor(initialViewport.height * initialAspectRatio))
        );

        if (Math.abs(fittedWidth - initialViewport.width) > 1) {
          await renderPresentation(sanitizedFileBuffer, fittedWidth, initialViewport.height);
        }

        if (!isCancelled) {
          setStatus('ready');
        }
      } catch (error) {
        if (!isCancelled) {
          setStatus('error');
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load presentation preview.');
        }
      }
    };

    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      if (entry.contentRect.width <= 0 || entry.contentRect.height <= 0) {
        return;
      }

      void loadPresentation();
    });
    resizeObserver.observe(container);

    void loadPresentation();

    return () => {
      isCancelled = true;
      resizeObserver?.disconnect();
      destroyPreview();
    };
  }, [objectKey, src]);

  return (
    <div className="relative h-full min-h-[70vh] overflow-hidden bg-[#eef3f7]">
      {status === 'loading' ? (
        <div className="absolute inset-0 z-[1] flex items-center justify-center bg-[#eef3f7] text-[15px] text-[var(--color-text-secondary)]">
          Loading presentation preview...
        </div>
      ) : null}

      {status === 'error' ? (
        <div className="flex min-h-[70vh] items-center justify-center p-8 text-center text-[16px] leading-7 text-[var(--color-text-secondary)]">
          <div>
            <p className="font-medium text-[var(--color-text-primary)]">Preview unavailable for this presentation.</p>
            <p className="mt-2">{errorMessage || `Open ${title} from the download button instead.`}</p>
          </div>
        </div>
      ) : null}

      <div
        ref={containerRef}
        className={status === 'error' ? 'hidden' : 'flex h-full min-h-[70vh] w-full items-center justify-center overflow-hidden p-4 sm:p-6'}
      />
    </div>
  );
};

export default PptxPreview;