import type { FC } from 'react';
import { BarChart } from './BarChart';
import type { StreamFrame } from './streamFrame';
import { Markdown } from './Markdown';
import { MetricCard } from './MetricCard';
import { Table } from './Table';

export type AskAiKindRenderer = FC<{ frame: StreamFrame }>;

/** uiKind → wrapper. Stream frames resolve here; hosts extend via AskAiCanvas `extras`. */
export const ASK_AI_WRAPPERS: Record<string, AskAiKindRenderer> = {
  mdRenderer: Markdown,
  table: Table,
  barchart: BarChart,
  barChart: BarChart,
  metricCard: MetricCard,
  metricsSimple: MetricCard,
  kpiRow: MetricCard,
};
