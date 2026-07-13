import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { LuCircleX, LuDownload } from 'react-icons/lu';

import { getHelpVideoStreamObjectUrl } from '../api/help-assets-api';
import { useSupportVideoPreviewStore } from '../stores/supportVideoPreviewStore';
import { downloadFile } from '../utils/downloadFile';

const FloatingVideoPreview: React.FC = () => {
  const { t } = useTranslation('common');
  const previewResource = useSupportVideoPreviewStore((state) => state.previewResource);
  const videoPlayerPosition = useSupportVideoPreviewStore((state) => state.videoPlayerPosition);
  const videoPlayerSize = useSupportVideoPreviewStore((state) => state.videoPlayerSize);
  const closeVideoPreview = useSupportVideoPreviewStore((state) => state.closeVideoPreview);
  const setVideoPlayerPosition = useSupportVideoPreviewStore((state) => state.setVideoPlayerPosition);
  const setVideoPlayerSize = useSupportVideoPreviewStore((state) => state.setVideoPlayerSize);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [isLoadingStream, setIsLoadingStream] = useState<boolean>(false);
  const ownedObjectUrlRef = useRef<string | null>(null);

  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const isDraggingVideoRef = useRef(false);
  const resizeStartRef = useRef({
    mouseX: 0,
    mouseY: 0,
    width: 1280,
    height: 720,
  });
  const isResizingVideoRef = useRef(false);

  const startVideoResize = (clientX: number, clientY: number) => {
    isResizingVideoRef.current = true;
    resizeStartRef.current = {
      mouseX: clientX,
      mouseY: clientY,
      width: videoPlayerSize.width,
      height: videoPlayerSize.height,
    };
  };

  useEffect(() => {
    if (previewResource?.previewKind !== 'video') return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeVideoPreview();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [closeVideoPreview, previewResource]);

  useEffect(() => {
    if (previewResource?.previewKind !== 'video') {
      if (ownedObjectUrlRef.current) {
        URL.revokeObjectURL(ownedObjectUrlRef.current);
        ownedObjectUrlRef.current = null;
      }
      setStreamUrl(null);
      setStreamError(null);
      setIsLoadingStream(false);
      return;
    }

    let cancelled = false;

    const loadStream = async () => {
      if (ownedObjectUrlRef.current) {
        URL.revokeObjectURL(ownedObjectUrlRef.current);
        ownedObjectUrlRef.current = null;
      }

      if (import.meta.env.DEV && previewResource.objectKey) {
        setIsLoadingStream(true);
        try {
          const objectUrl = await getHelpVideoStreamObjectUrl(previewResource.objectKey);
          if (cancelled) {
            URL.revokeObjectURL(objectUrl);
            return;
          }

          ownedObjectUrlRef.current = objectUrl;
          setStreamUrl(objectUrl);
          setStreamError(null);
          setIsLoadingStream(false);
          return;
        } catch (error) {
          if (cancelled) {
            return;
          }

          console.error('Failed to create local video stream object URL', error);
        }
      }

      if (previewResource.previewUrl) {
        setStreamUrl(previewResource.previewUrl);
        setStreamError(null);
        setIsLoadingStream(false);
        return;
      }

      setStreamUrl(null);
      setStreamError(t('filePreview?.videoStreamError'));
      setIsLoadingStream(false);
    };

    void loadStream();

    return () => {
      cancelled = true;
    };
  }, [previewResource]);

  useEffect(() => {
    return () => {
      if (ownedObjectUrlRef.current) {
        URL.revokeObjectURL(ownedObjectUrlRef.current);
        ownedObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (previewResource?.previewKind !== 'video') return;

    const handlePointerMove = (event: PointerEvent) => {
      if (isResizingVideoRef.current) {
        const nextWidth = Math.max(
          280,
          Math.min(
            window.innerWidth - videoPlayerPosition.x - 12,
            resizeStartRef.current.width + (event.clientX - resizeStartRef.current.mouseX)
          )
        );
        const nextHeight = Math.max(
          180,
          Math.min(
            window.innerHeight - videoPlayerPosition.y - 12,
            resizeStartRef.current.height + (event.clientY - resizeStartRef.current.mouseY)
          )
        );
        setVideoPlayerSize({ width: nextWidth, height: nextHeight });
        return;
      }

      if (!isDraggingVideoRef.current) return;

      const nextX = Math.max(
        12,
        Math.min(window.innerWidth - videoPlayerSize.width - 12, event.clientX - dragOffsetRef.current.x)
      );
      const nextY = Math.max(
        12,
        Math.min(window.innerHeight - videoPlayerSize.height - 12, event.clientY - dragOffsetRef.current.y)
      );
      setVideoPlayerPosition({ x: nextX, y: nextY });
    };

    const handlePointerUp = () => {
      isDraggingVideoRef.current = false;
      isResizingVideoRef.current = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [previewResource, setVideoPlayerPosition, setVideoPlayerSize, videoPlayerPosition.x, videoPlayerPosition.y, videoPlayerSize.width, videoPlayerSize.height]);

  useLayoutEffect(() => {
    if (previewResource?.previewKind !== 'video') return;

    const width = Math.min(1280, window.innerWidth - 120);
    const height = Math.min(Math.round((width * 9) / 16), window.innerHeight - 120);
    setVideoPlayerSize({ width, height });
    setVideoPlayerPosition({
      x: Math.max(24, Math.round((window.innerWidth - width) / 2)),
      y: Math.max(24, Math.round((window.innerHeight - height) / 2)),
    });
  }, [previewResource, setVideoPlayerPosition, setVideoPlayerSize]);

  if (previewResource?.previewKind !== 'video' || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className="fixed z-[1500] overflow-hidden rounded-[18px] border border-[color-mix(in_srgb,var(--color-border-focus)_70%,var(--color-border-default))] bg-[#0b1120] shadow-[0_24px_80px_rgba(15,23,42,0.45)]"
      style={{
        left: `${videoPlayerPosition.x}px`,
        top: `${videoPlayerPosition.y}px`,
        width: `${videoPlayerSize.width}px`,
        height: `${videoPlayerSize.height}px`,
      }}
    >
      <div
        className="flex cursor-move items-center justify-between bg-[#111827] px-3 py-2 text-white"
        onMouseDown={(event) => {
          isDraggingVideoRef.current = true;
          const bounds = event.currentTarget.parentElement?.getBoundingClientRect();
          dragOffsetRef.current = {
            x: event.clientX - (bounds?.left ?? 0),
            y: event.clientY - (bounds?.top ?? 0),
          };
        }}
      >
        <div className="min-w-0 pr-3">
          <p className="truncate text-[13px] font-medium">{previewResource.title}</p>
          <p className="text-[11px] uppercase tracking-[0.14em] text-white/60">{t('filePreview?.miniPlayer')}</p>
        </div>

        <div className="flex items-center gap-2">
          {previewResource.downloadUrl ? (
            <button
              type="button"
              onClick={async () => {
                if (!previewResource.downloadUrl) return;
                await downloadFile(previewResource.downloadUrl);
              }}
              className="inline-flex items-center gap-1 rounded-[8px] bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-white/20"
            >
              <span>{t('actions?.download')}</span>
              <LuDownload className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : null}

          <button
            type="button"
            aria-label={t('filePreview?.closeVideoPreview')}
            onClick={closeVideoPreview}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LuCircleX className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoadingStream ? (
        <div className="flex h-[calc(100%-48px)] items-center justify-center bg-[linear-gradient(180deg,#0b1120_0%,#111827_100%)] px-8 text-center text-white/80">
          <div>
            <p className="text-[16px] font-medium text-white">{t('filePreview?.videoLoading')}</p>
            <p className="mt-2 text-[13px] leading-6">{t('filePreview?.videoLoadingHint')}</p>
          </div>
        </div>
      ) : streamUrl ? (
        <video
          src={streamUrl}
          className="h-[calc(100%-48px)] w-full bg-black object-contain"
          controls
          autoPlay
          playsInline
          preload="metadata"
        />
      ) : (
        <div className="flex h-[calc(100%-48px)] items-center justify-center bg-[linear-gradient(180deg,#0b1120_0%,#111827_100%)] px-8 text-center text-white/80">
          <div>
            <p className="text-[16px] font-medium text-white">{t('filePreview?.videoUnavailable')}</p>
            <p className="mt-2 text-[13px] leading-6">{streamError ?? t('filePreview?.videoNoPreviewSource')}</p>
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label={t('filePreview?.resizeVideoPreview')}
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          startVideoResize(event.clientX, event.clientY);
        }}
        className="absolute bottom-2 right-2 h-8 w-8 cursor-se-resize rounded-md border border-white/15 bg-black/45 text-white/90 shadow-[0_8px_24px_rgba(15,23,42,0.35)] transition-colors hover:bg-black/65 hover:text-white"
        style={{ touchAction: 'none' }}
      >
        <span className="absolute bottom-[6px] right-[6px] h-3.5 w-3.5 border-b-2 border-r-2 border-current" />
      </button>
    </div>,
    document.body
  );
};

export default FloatingVideoPreview;