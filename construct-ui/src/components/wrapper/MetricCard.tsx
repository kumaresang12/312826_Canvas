import type { FC } from 'react';
import { MetricsSimple } from '@riai/canvas-ui';
import { asArray, asRecord, asString, type StreamFrame } from './streamFrame';

/**
 * Thin adapter — same idea as AppSidebar: pass Framework props through.
 * Stream `frame.data` should match MetricsSimple: `{ title, subtitle, type?, trend?, change? }`
 * or `{ items: [...] }` for a row of cards.
 */
export const MetricCard: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  const items = asArray<Record<string, unknown>>(data.items);
  const list = items.length > 0 ? items : [data];

  return (
    <div className="ask-ai-metrics">
      {frame.title ? <h3 className="ask-ai-surface__title">{frame.title}</h3> : null}
      <div className="ask-ai-metrics__grid">
        {list.map((item, i) => {
          const m = asRecord(item);
          return (
            <MetricsSimple
              key={i}
              title={asString(m.title)}
              subtitle={asString(m.subtitle)}
              type={m.type === 'simple' || m.type === 'trend' ? m.type : 'modern'}
              trend={m.trend === 'negative' ? 'negative' : 'positive'}
              change={asString(m.change) || undefined}
            />
          );
        })}
      </div>
    </div>
  );
};
