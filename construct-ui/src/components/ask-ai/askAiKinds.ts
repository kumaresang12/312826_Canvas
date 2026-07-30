/**
 * Ask AI uiKind names — shared by the stream router and wrapper registry.
 * Keep in sync when adding a wrapper.
 */
export const ASK_AI_WRAPPER_KINDS = [
  'mdRenderer',
  'table',
  'barchart',
  'barChart',
  'metricCard',
  'metricsSimple',
  'kpiRow',
] as const;

export type AskAiWrapperKind = (typeof ASK_AI_WRAPPER_KINDS)[number];

/** Extra Ask AI canvas kinds rendered outside the wrapper registry (media). */
export const ASK_AI_MEDIA_KINDS = ['videoRenderer', 'imageRenderer'] as const;
