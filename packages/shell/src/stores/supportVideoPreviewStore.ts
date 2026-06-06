import { create } from 'zustand';

import type { ResourceCard } from '../pages/helpSupportData';

interface VideoPlayerPosition {
  x: number;
  y: number;
}

interface VideoPlayerSize {
  width: number;
  height: number;
}

interface SupportVideoPreviewStore {
  previewResource: ResourceCard | null;
  videoPlayerPosition: VideoPlayerPosition;
  videoPlayerSize: VideoPlayerSize;
  openVideoPreview: (resource: ResourceCard) => void;
  closeVideoPreview: () => void;
  setVideoPlayerPosition: (position: VideoPlayerPosition) => void;
  setVideoPlayerSize: (size: VideoPlayerSize) => void;
}

export const useSupportVideoPreviewStore = create<SupportVideoPreviewStore>((set) => ({
  previewResource: null,
  videoPlayerPosition: { x: 24, y: 24 },
  videoPlayerSize: { width: 1280, height: 720 },
  openVideoPreview: (resource) => set({ previewResource: resource }),
  closeVideoPreview: () => set({ previewResource: null }),
  setVideoPlayerPosition: (position) => set({ videoPlayerPosition: position }),
  setVideoPlayerSize: (size) => set({ videoPlayerSize: size }),
}));