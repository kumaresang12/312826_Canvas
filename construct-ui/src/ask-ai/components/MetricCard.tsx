import { ReactNode } from 'react';
import { MetricsSimple, MetricsIcon03, MetricsChart01 } from '@riai/canvas-ui';

interface MetricDataPoint {
  [key: string]: string | number;
}

interface MetricConfig {
  id: string;
  title: string;
  subtitle: string;
  type: 'simple' | 'icon' | 'chart';
  trend: 'positive' | 'negative';
  change: string;
  changeDescription?: string;
  chartData?: MetricDataPoint[];
  footer?: ReactNode;
  color?: string;
}

interface DynamicMetricResponse {
  success: boolean;
  metrics: MetricConfig[];
}

interface DynamicMetricRendererProps {
  data: DynamicMetricResponse;
  layout?: 'grid' | 'row' | 'column';
  columns?: number;
}

const getGridClasses = (columns: number = 3): string => {
  const colMap: { [key: number]: string } = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
  };
  return colMap[columns] || colMap[3];
};

export function renderDynamicMetrics({
  data,
  layout = 'grid',
  columns = 3,
}: DynamicMetricRendererProps) {
  const { metrics } = data;

  const containerClasses = {
    grid: `grid gap-6 ${getGridClasses(columns)}`,
    row: 'flex gap-6 overflow-x-auto',
    column: 'flex flex-col gap-6',
  };

  return (
    <div className={containerClasses[layout]}>
      {metrics.map((metric) => {
        if (metric.type === 'simple') {
          return (
            <MetricsSimple
              key={metric.id}
              title={metric.title}
              subtitle={metric.subtitle}
              type="simple"
              trend={metric.trend}
              change={metric.change}
              footer={metric.footer}
            />
          );
        }

        if (metric.type === 'icon') {
          return (
            <MetricsIcon03
              key={metric.id}
              title={metric.title}
              subtitle={metric.subtitle}
              change={metric.change}
              changeTrend={metric.trend}
            />
          );
        }

        if (metric.type === 'chart' && metric.chartData) {
          return (
            <MetricsChart01
              key={metric.id}
              title={metric.title}
              subtitle={metric.subtitle}
              change={metric.change}
              changeDescription={metric.changeDescription}
              trend={metric.trend}
            />
          );
        }

        return null;
      })}
    </div>
  );
}