import type { CSSProperties, FC } from 'react';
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

/** Maps a streamed `barchart` / `barChart` frame onto Framework chart primitives. */
export const BarChart: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  const labels = asArray<string>(data.labels).map((l) => asString(l));
  const values = asArray<unknown>(data.values).map((n) =>
    typeof n === 'number' ? n : Number(n) || 0,
  );
  const unit = asString(data.unit) || undefined;
  if (labels.length === 0 || values.length === 0) return null;

  const chartData = labels.map((label, i) => ({ label, value: values[i] ?? 0 }));
  const chartBox: CSSProperties = { width: '100%', height: 280 };

  return (
    <section className="ask-ai-surface">
      {frame.title ? <h3 className="ask-ai-surface__title">{frame.title}</h3> : null}
      <div style={chartBox}>
        <ResponsiveContainer width="100%" height="100%">
          <UiBarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-border-secondary)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={36}
              tick={{ fontSize: 12 }}
              unit={unit ? ` ${unit}` : undefined}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Bar
              dataKey="value"
              fill="var(--color-fg-brand-primary)"
              radius={[6, 6, 0, 0]}
              maxBarSize={40}
            />
          </UiBarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
