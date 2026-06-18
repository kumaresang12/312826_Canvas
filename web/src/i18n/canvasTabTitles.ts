import i18n from './config';

const CANVAS_TAB_TITLE_KEYS: Record<string, string> = {
  dashboard: 'canvasTabs?.dashboard',
  documentViewer: 'canvasTabs?.documentViewer',
  document: 'canvasTabs?.document',
  amsticketdetails: 'canvasTabs?.amsticketdetails',
};

export function getCanvasTabTitle(uiKind: string): string {
  const key = CANVAS_TAB_TITLE_KEYS[uiKind];
  if (key) {
    return i18n.t(key, { ns: 'navigation' });
  }

  return uiKind
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}
