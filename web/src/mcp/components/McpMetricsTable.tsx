import React, { useCallback, useEffect, useState } from 'react';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

/** One row in the Value Driver Metrics table */
export interface MetricsRow {
  /** Long-form KPI description */
  metric: string;
  /** Parent value driver name (e.g. "Digital Channels") */
  valueDriver: string;
  /** Unit options for the dropdown */
  unitOptions?: string[];
  /** Pre-selected unit */
  unit?: string;
  /** Desired trend options for the dropdown */
  trendOptions?: string[];
  /** Pre-selected trend */
  trend?: string;
  /** As-If value (read-only display) */
  asIfValue?: number;
  /** Ambition value (read-only display) */
  ambitionValue?: number;
}

export interface McpMetricsTableProps {
  label?: string;
  name?: string;
  rows: MetricsRow[];
  /** Bubble changes up to parent form via  key → serialised JSON string */
  onChange?: (key: string, value: string) => void;
  /** Callback when Upload Template button is clicked */
  onUploadTemplate?: () => void;
}

/* ------------------------------------------------------------------ */
/*  Row state                                                          */
/* ------------------------------------------------------------------ */
interface RowState {
  unit: string;
  trend: string;
  asIf: number;
  ambition: number;
}

/* ------------------------------------------------------------------ */
/*  Info tooltip (ⓘ)                                                   */
/* ------------------------------------------------------------------ */
const InfoTooltip: React.FC<{ text: string }> = ({ text }) => (
  <span className="mcp-mt__info" title={text} aria-label={text}>
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.4" />
      <text x="8" y="11.5" textAnchor="middle" fill="currentColor" fontSize="9" fontWeight="600">i</text>
    </svg>
  </span>
);

/* ------------------------------------------------------------------ */
/*  Value label (read-only display)                                    */
/* ------------------------------------------------------------------ */
interface ValueLabelProps {
  value: number;
  unit?: string;
}

const ValueLabel: React.FC<ValueLabelProps> = ({ value, unit = '' }) => (
  <div className="mcp-mt__value-label">
    <span className="mcp-mt__value-text">{value}{unit}</span>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Text label (read-only display for unit/trend)                      */
/* ------------------------------------------------------------------ */
interface TextLabelProps {
  text: string;
}

const TextLabel: React.FC<TextLabelProps> = ({ text }) => (
  <div className="mcp-mt__text-label">
    <span className="mcp-mt__text-value">{text}</span>
  </div>
);

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export const McpMetricsTable: React.FC<McpMetricsTableProps> = ({
  label,
  name,
  rows,
  onChange,
  onUploadTemplate,
}) => {
  const fieldKey = label ?? name ?? 'metricsTable';

  // Initialise row state from props
  const [rowStates, setRowStates] = useState<RowState[]>(() =>
    rows.map((r) => ({
      unit: r.unit ?? (r.unitOptions?.[0] ?? '%'),
      trend: r.trend ?? (r.trendOptions?.[0] ?? 'Increasing'),
      asIf: r.asIfValue ?? 0,
      ambition: r.ambitionValue ?? 0,
    })),
  );

  // Bubble serialised state to parent form
  useEffect(() => {
    if (!onChange) return;
    const serialised = rows.map((r, i) => ({
      metric: r.metric,
      valueDriver: r.valueDriver,
      ...rowStates[i],
    }));
    onChange(fieldKey, JSON.stringify(serialised));
  }, [rowStates, rows, fieldKey, onChange]);

  const updateRow = useCallback((idx: number, patch: Partial<RowState>) => {
    setRowStates((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }, []);

  if (rows.length === 0) return null;

  return (
    <div className="mcp-mt" role="table" aria-label={fieldKey}>
      {/* Header bar with Upload Template button */}
      <div className="mcp-mt__toolbar">
        <button
          type="button"
          className="mcp-mt__upload-btn"
          onClick={onUploadTemplate}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1v10M8 1L4 5M8 1l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M1 11v2a2 2 0 002 2h10a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Upload Template
        </button>
      </div>
      <div className="mcp-mt__scroll">
      <div className="mcp-mt__grid">
      {/* Header */}
      <div className="mcp-mt__header" role="row">
        <div className="mcp-mt__th mcp-mt__th--metric" role="columnheader">Value Driver Metrics</div>
        <div className="mcp-mt__th mcp-mt__th--driver" role="columnheader">Value Drivers</div>
        <div className="mcp-mt__th mcp-mt__th--unit" role="columnheader">Unit</div>
        <div className="mcp-mt__th mcp-mt__th--trend" role="columnheader">
          Desired Trend
          <InfoTooltip text="The direction in which this metric should move to indicate improvement" />
        </div>
        <div className="mcp-mt__th mcp-mt__th--state" role="columnheader">
          As If Values
        </div>
        <div className="mcp-mt__th mcp-mt__th--state" role="columnheader">Ambition Values</div>
      </div>

      {/* Rows */}
      {rows.map((row, idx) => {
        const state = rowStates[idx];
        const rowId = `mcp-mt-row-${idx}`;
        return (
          <div key={rowId} className="mcp-mt__row" role="row">
            {/* Metric description */}
            <div className="mcp-mt__td mcp-mt__td--metric" role="cell">
              {row.metric}
            </div>

            {/* Value driver */}
            <div className="mcp-mt__td mcp-mt__td--driver" role="cell">
              {row.valueDriver}
            </div>

            {/* Unit (read-only) */}
            <div className="mcp-mt__td mcp-mt__td--unit" role="cell">
              <TextLabel text={state.unit} />
            </div>

            {/* Desired Trend (read-only) */}
            <div className="mcp-mt__td mcp-mt__td--trend" role="cell">
              <TextLabel text={state.trend} />
            </div>

            {/* As If Values (read-only) */}
            <div className="mcp-mt__td mcp-mt__td--state" role="cell">
              <ValueLabel value={state.asIf} unit={state.unit === '%' ? '%' : ''} />
            </div>

            {/* Ambition Values (read-only) */}
            <div className="mcp-mt__td mcp-mt__td--state" role="cell">
              <ValueLabel value={state.ambition} unit={state.unit === '%' ? '%' : ''} />
            </div>
          </div>
        );
      })}
      </div>{/* end mcp-mt__grid */}
      </div>{/* end mcp-mt__scroll */}
    </div>
  );
};
