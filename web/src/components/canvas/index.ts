export type {
  AskModeItem,
  CanvasProps,
  CanvasToastState,
  DocTab,
  PublishedCodeLaunchRequest,
  ViewTab,
} from './types';

export {
  BOTTOM_PANEL_HEIGHT_DEFAULT_VH,
  BOTTOM_PANEL_HEIGHT_MAX_VH,
  BOTTOM_PANEL_HEIGHT_MIN_VH,
  CANVAS_EMBEDDED_PANEL_HEIGHT,
  CONTENT_PANEL_HEIGHT_DEFAULT_VH,
  CONTENT_PANEL_HEIGHT_MAX_VH,
  CONTENT_PANEL_HEIGHT_MIN_VH,
  PROJECT_PANEL_HEIGHT_DEFAULT_PX,
  PROJECT_PANEL_HEIGHT_MAX_PERCENT,
  PROJECT_PANEL_HEIGHT_MIN_PX,
} from './constants';

export {
  arePanelPropsEquivalent,
  createPanelStepFromHierarchicalStep,
  createPanelStepFromHierarchicalSubStep,
  openVideoInNewTab,
} from './canvasPanelSteps';

export { getInitialDocTabs, INITIAL_ACTIVE_DOC_TAB_ID } from './initialDocTabs';
export { CanvasDocTabBar } from './CanvasDocTabBar';
export { CanvasEmbeddedTabContent } from './CanvasEmbeddedTabContent';
export { CanvasToasts } from './CanvasToasts';
export { CanvasView } from './CanvasView';
export { useCanvasController, type CanvasViewModel } from './useCanvasController';
export { useCanvasDocTabs } from './hooks/useCanvasDocTabs';
export { useCanvasJourneyState } from './hooks/useCanvasJourneyState';
export { useCanvasPanelState } from './hooks/useCanvasPanelState';
export { useCanvasStreamSync } from './hooks/useCanvasStreamSync';
