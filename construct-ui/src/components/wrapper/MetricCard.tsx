import type { FC } from 'react';
import { MetricsSimple } from '@riai/canvas-ui';
import { asArray, asRecord, asString, type StreamFrame } from './streamFrame';

type Kpi = { label?: string; value?: string; change?: string; trend?: string };

/** Maps a streamed metric/kpi frame onto Framework MetricsSimple. */
export const MetricCard: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  let items = asArray<Kpi>(data.items);
  if (items.length === 0 && (data.value || data.label || data.subtitle)) {
    items = [
      {
        label: asString(data.subtitle ?? data.label, 'Metric'),
        value: asString(data.value, '—'),
        change: asString(data.change) || undefined,
        trend: asString(data.trend) || undefined,
      },
    ];
  }
  if (items.length === 0) return null;

  return (
    <div className="ask-ai-metrics">
      {frame.title ? <h3 className="ask-ai-surface__title">{frame.title}</h3> : null}
      <div className="ask-ai-metrics__grid">
        {items.map((item, i) => (
          <MetricsSimple
            key={`${asString(item.label, 'metric')}-${i}`}
            subtitle={asString(item.label, 'Metric')}
            title={asString(item.value, '—')}
            change={item.change}
            type="modern"
            trend={item.trend === 'negative' ? 'negative' : 'positive'}
          />
        ))}
      </div>
    </div>
  );
};
