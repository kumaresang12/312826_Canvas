import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ChartActiveDot,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from '@riai/canvas-ui';

interface ChartDataResponse {
  success: boolean;
  chartType: 'line' | 'bar' | 'area' | 'pie' | 'radial';
  title?: string;
  data: any[];
  xAxisKey?: string;
  height?: number;
}

interface LineConfig {
  dataKey: string;
  stroke: string;
  name: string;
}

interface DynamicChartProps {
  chartData: ChartDataResponse;
  lines?: LineConfig[];
  bars?: LineConfig[];
  pieKey?: string;
  radialKey?: string;
}

export function renderDynamicChart({
  chartData,
  lines = [],
  bars = [],
  pieKey = 'value',
  radialKey = 'value',
}: DynamicChartProps) {
  const height = chartData.height || 320;
  const xAxisKey = chartData.xAxisKey || 'month';

  switch (chartData.chartType) {
    case 'line':
      return (
        <div className="p-4 bg-white rounded-lg border border-secondary">
          {chartData.title && (
            <h3 className="text-lg font-semibold mb-4">{chartData.title}</h3>
          )}
          <ResponsiveContainer width="100%" height={height}>
            <LineChart data={chartData.data}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border-secondary" />
              <XAxis dataKey={xAxisKey} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              {lines.length > 0 && <Legend content={<ChartLegendContent />} />}
              {lines.map((line, idx) => (
                <Line
                  key={idx}
                  type="monotone"
                  dataKey={line.dataKey}
                  stroke={line.stroke}
                  strokeWidth={2}
                  dot={false}
                  activeDot={<ChartActiveDot />}
                  name={line.name}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      );

    case 'bar':
      return (
        <div className="p-4 bg-white rounded-lg border border-secondary">
          {chartData.title && (
            <h3 className="text-lg font-semibold mb-4">{chartData.title}</h3>
          )}
          <ResponsiveContainer width="100%" height={height}>
            <BarChart data={chartData.data}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border-secondary" />
              <XAxis dataKey={xAxisKey} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              {bars.length > 0 && <Legend content={<ChartLegendContent />} />}
              {bars.map((bar, idx) => (
                <Bar key={idx} dataKey={bar.dataKey} fill={bar.stroke} name={bar.name} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

    case 'area':
      return (
        <div className="p-4 bg-white rounded-lg border border-secondary">
          {chartData.title && (
            <h3 className="text-lg font-semibold mb-4">{chartData.title}</h3>
          )}
          <ResponsiveContainer width="100%" height={height}>
            <AreaChart data={chartData.data}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border-secondary" />
              <XAxis dataKey={xAxisKey} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <ChartTooltip content={<ChartTooltipContent />} />
              {lines.length > 0 && <Legend content={<ChartLegendContent />} />}
              {lines.map((line, idx) => (
                <Area
                  key={idx}
                  type="monotone"
                  dataKey={line.dataKey}
                  stroke={line.stroke}
                  fill={line.stroke}
                  fillOpacity={0.2}
                  name={line.name}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );

    case 'pie':
      return (
        <div className="p-4 bg-white rounded-lg border border-secondary">
          {chartData.title && (
            <h3 className="text-lg font-semibold mb-4">{chartData.title}</h3>
          )}
          <ResponsiveContainer width="100%" height={height}>
            <PieChart>
              <Pie
                data={chartData.data}
                dataKey={pieKey}
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={100}
              >
                {chartData.data.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={entry.fill || '#8884d8'} />
                ))}
              </Pie>
              <ChartTooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );

    case 'radial':
      return (
        <div className="p-4 bg-white rounded-lg border border-secondary">
          {chartData.title && (
            <h3 className="text-lg font-semibold mb-4">{chartData.title}</h3>
          )}
          <ResponsiveContainer width="100%" height={height}>
            <RadialBarChart data={chartData.data}>
              <RadialBar dataKey={radialKey} />
              <Legend />
              <ChartTooltip />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
      );

    default:
      return <div>Unsupported chart type</div>;
  }
}