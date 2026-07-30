import type { FC } from 'react';
import {
  Bar,
  BarChart as UiBarChart,
  CartesianGrid,
  ChartTooltip,
  ChartTooltipContent,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from '@riai/canvas-ui';
import { asArray, asRecord, asString, type StreamFrame } from './streamFrame';

/**
 * Thin adapter — same idea as AppSidebar: compose Framework chart primitives
 * (Storybook Components/Charts → Bar — grouped).
 * Stream `frame.data`: `{ data: Row[], xKey?, yKey?, unit? }`.
 */
export const BarChart: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  const rows = asArray<Record<string, string | number>>(data.data);
  if (rows.length === 0) return null;

  const xKey = asString(data.xKey, 'label');
  const yKey = asString(data.yKey, 'value');
  const unit = asString(data.unit) || undefined;

  return (
    <section className="ask-ai-surface">
      {frame.title ? <h3 className="ask-ai-surface__title">{frame.title}</h3> : null}
      <ResponsiveContainer width="100%" height={320}>
        <UiBarChart data={rows} barGap={4}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={xKey} />
          <YAxis unit={unit ? ` ${unit}` : undefined} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar
            dataKey={yKey}
            fill="var(--color-utility-brand-600)"
            radius={[4, 4, 0, 0]}
          />
        </UiBarChart>
      </ResponsiveContainer>
    </section>
  );
};
