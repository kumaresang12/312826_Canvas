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
  /** As-Is default (0–100) */
  asIsValue?: number;
  /** Ambition default (0–100) */
  ambitionValue?: number;
}

export interface McpMetricsTableProps {
  label?: string;
  name?: string;
  rows: MetricsRow[];
  /** Bubble changes up to parent form via  key → serialised JSON string */
  onChange?: (key: string, value: string) => void;
}

/* ------------------------------------------------------------------ */
/*  Row state                                                          */
/* ------------------------------------------------------------------ */
interface RowState {
  unit: string;
  trend: string;
  asIs: number;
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
/*  Numeric input with 0–100 range label                               */
/* ------------------------------------------------------------------ */
interface NumericInputProps {
  value: number;
  onChange: (v: number) => void;
  id: string;
}

const NumericInput: React.FC<NumericInputProps> = ({ value, onChange, id }) => {
  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value.replace(/[^0-9]/g, '');
      const num = raw === '' ? 0 : Math.min(100, Number(raw));
      onChange(num);
    },
    [onChange],
  );

  return (
    <div className="mcp-mt__numeric">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        className="mcp-mt__numeric-input"
        value={value}
        onChange={handleChange}
        aria-label={`${id} value`}
      />
      <span className="mcp-mt__numeric-range">0 – 100</span>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Dropdown                                                           */
/* ------------------------------------------------------------------ */
interface DropdownProps {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  id: string;
}

const Dropdown: React.FC<DropdownProps> = ({ value, options, onChange, id }) => (
  <select
    id={id}
    className="mcp-mt__select"
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {options.map((opt) => (
      <option key={opt} value={opt}>
        {opt}
      </option>
    ))}
  </select>
);

/* ------------------------------------------------------------------ */
/*  Main component                                                     */
/* ------------------------------------------------------------------ */

export const McpMetricsTable: React.FC<McpMetricsTableProps> = ({
  label,
  name,
  rows,
  onChange,
}) => {
  const fieldKey = label ?? name ?? 'metricsTable';

  // Initialise row state from props
  const [rowStates, setRowStates] = useState<RowState[]>(() =>
    rows.map((r) => ({
      unit: r.unit ?? (r.unitOptions?.[0] ?? '%'),
      trend: r.trend ?? (r.trendOptions?.[0] ?? 'Increasing'),
      asIs: r.asIsValue ?? 0,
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
      <div className="mcp-mt__scroll">
      <div className="mcp-mt__grid">
      {/* Header */}
      <div className="mcp-mt__header" role="row">
        <div className="mcp-mt__th mcp-mt__th--metric" role="columnheader">Value Driver Metrics</div>
        <div className="mcp-mt__th mcp-mt__th--driver" role="columnheader">Value Drivers</div>
        <div className="mcp-mt__th mcp-mt__th--unit" role="columnheader">
          Unit<span className="mcp-mt__required">*</span>
        </div>
        <div className="mcp-mt__th mcp-mt__th--trend" role="columnheader">
          Desired Trend<span className="mcp-mt__required">*</span>
          <InfoTooltip text="The direction in which this metric should move to indicate improvement" />
        </div>
        <div className="mcp-mt__th mcp-mt__th--state" role="columnheader">
          As-Is State<span className="mcp-mt__required">*</span>
        </div>
        <div className="mcp-mt__th mcp-mt__th--state" role="columnheader">Ambition State</div>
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

            {/* Unit dropdown */}
            <div className="mcp-mt__td mcp-mt__td--unit" role="cell">
              <Dropdown
                id={`${rowId}-unit`}
                value={state.unit}
                options={row.unitOptions ?? ['%', '#', '$', '€']}
                onChange={(v) => updateRow(idx, { unit: v })}
              />
            </div>

            {/* Desired Trend dropdown */}
            <div className="mcp-mt__td mcp-mt__td--trend" role="cell">
              <Dropdown
                id={`${rowId}-trend`}
                value={state.trend}
                options={row.trendOptions ?? ['Increasing', 'Decreasing', 'Stable']}
                onChange={(v) => updateRow(idx, { trend: v })}
              />
            </div>

            {/* As-Is State input */}
            <div className="mcp-mt__td mcp-mt__td--state" role="cell">
              <NumericInput
                id={`${rowId}-asis`}
                value={state.asIs}
                onChange={(v) => updateRow(idx, { asIs: v })}
              />
            </div>

            {/* Ambition State input */}
            <div className="mcp-mt__td mcp-mt__td--state" role="cell">
              <NumericInput
                id={`${rowId}-ambition`}
                value={state.ambition}
                onChange={(v) => updateRow(idx, { ambition: v })}
              />
            </div>
          </div>
        );
      })}
      </div>{/* end mcp-mt__grid */}
      </div>{/* end mcp-mt__scroll */}
    </div>
  );
};
