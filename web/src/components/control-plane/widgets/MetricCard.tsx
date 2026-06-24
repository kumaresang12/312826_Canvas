import numeral from 'numeral';
import React from 'react';
import { RiArrowDownSLine, RiArrowUpSLine, RiSubtractLine } from 'react-icons/ri';

import type { WidgetComponentProps } from './WidgetWrapper';

export default function MetricCard({ widget, scalarData }: WidgetComponentProps) {
  if (!scalarData) {
    return (
      <div className="flex items-center justify-center h-full p-4">
        <p className="text-text-secondary text-body-sm">No data</p>
      </div>
    );
  }

  const { value, unit = '', trend, trendDirection, formatted } = scalarData;

  // Format the primary value
  let displayValue = formatted;
  if (!displayValue) {
    if (value >= 1_000_000) {
      displayValue = numeral(value).format('0.0a').toUpperCase();
    } else if (value >= 1_000) {
      displayValue = numeral(value).format('0,0');
    } else if (value % 1 !== 0) {
      displayValue = numeral(value).format('0.00');
    } else {
      displayValue = numeral(value).format('0,0');
    }
    if (unit && !displayValue.includes(unit)) {
      displayValue = unit === '$' ? `$${displayValue}` : `${displayValue}${unit}`;
    }
  }

  const trendAbs = trend !== undefined ? Math.abs(trend) : undefined;
  const isPositive = trendDirection === 'up';
  const isFlat = trendDirection === 'flat' || trendDirection === undefined;

  // For cost/latency, up = bad; for requests/tokens, up = good
  const trendColor = isFlat
    ? 'text-text-secondary'
    : trendDirection === 'up'
      ? 'text-success'
      : 'text-danger';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '12px 16px',
        height: '100%',
        gap: '4px',
      }}
    >
      <p
        style={{
          fontSize: '1.875rem',
          fontWeight: 700,
          lineHeight: 1.1,
          color: 'var(--color-text-primary, #1e293b)',
          letterSpacing: '-0.02em',
        }}
      >
        {displayValue}
      </p>

      {trendAbs !== undefined && (
        <div className="flex items-center gap-1">
          <span className={`flex items-center text-body-sm font-medium ${trendColor}`}>
            {isFlat ? (
              <RiSubtractLine size={14} />
            ) : isPositive ? (
              <RiArrowUpSLine size={14} />
            ) : (
              <RiArrowDownSLine size={14} />
            )}
            {trendAbs.toFixed(1)}%
          </span>
          <span className="text-caption text-text-secondary">vs last period</span>
        </div>
      )}

      {widget.description && (
        <p className="text-caption text-text-secondary mt-1">{widget.description}</p>
      )}
    </div>
  );
}
