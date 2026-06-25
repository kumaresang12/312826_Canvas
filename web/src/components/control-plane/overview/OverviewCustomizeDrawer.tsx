import React from 'react';
import ReactDOM from 'react-dom';

import { MOCK_OVERVIEW_KPIS } from '../../../mocks/controlPlane/mockOverview';
import {
  ALL_KPI_IDS,
  ALL_WIDGET_IDS,
  type KpiId,
  type WidgetId,
  useOverviewStore,
} from '../../../stores/useOverviewStore';

const WIDGET_LABELS: Record<WidgetId, string> = {
  requests_over_time:   'Requests Over Time',
  top_agents:           'Top Agents by Requests',
  status_summary:       'Status Summary',
  key_insights:         'Key Insights',
  recent_errors:        'Recent Errors',
  latency_distribution: 'Latency Distribution',
  slow_traces:          'Top Slow Traces',
};

const KPI_LABELS: Record<KpiId, string> = Object.fromEntries(
  MOCK_OVERVIEW_KPIS.map((k) => [k.id, k.label])
) as Record<KpiId, string>;

export default function OverviewCustomizeDrawer() {
  const {
    draftLayout,
    draftToggleWidget,
    draftMoveWidget,
    draftToggleKpi,
    saveLayout,
    cancelEditMode,
    resetLayout,
  } = useOverviewStore();

  if (!draftLayout) return null;

  const { visibleWidgets, visibleKpis } = draftLayout;

  return ReactDOM.createPortal(
    <div
      style={{
        position: 'fixed',
        top: 0, right: 0, bottom: 0,
        width: 320,
        background: 'var(--color-bg-panel)',
        borderLeft: '1px solid var(--color-border-default)',
        boxShadow: '-8px 0 24px rgba(0,0,0,0.12)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 5000,
      }}
    >
      {/* Header */}
      <div style={{
        padding: '16px 20px',
        borderBottom: '1px solid var(--color-border-default)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Customize Overview
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary)' }}>
            Show/hide widgets and choose KPI cards
          </p>
        </div>
        <button
          onClick={cancelEditMode}
          style={{
            width: 28, height: 28, border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)', background: 'transparent',
            color: 'var(--color-text-muted)', cursor: 'pointer', fontSize: 16,
          }}
        >
          ×
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* KPI Cards */}
        <section>
          <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
            KPI Cards
          </p>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--color-text-secondary)' }}>
            Select 3–6 cards to display
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {ALL_KPI_IDS.map((id) => {
              const checked = visibleKpis.includes(id);
              const wouldRemoveMin = checked && visibleKpis.length <= 3;
              const wouldExceedMax = !checked && visibleKpis.length >= 6;
              const disabled = wouldRemoveMin || wouldExceedMax;
              return (
                <ToggleRow
                  key={id}
                  label={KPI_LABELS[id]}
                  checked={checked}
                  disabled={disabled}
                  hint={wouldRemoveMin ? 'Min 3 required' : wouldExceedMax ? 'Max 6 reached' : undefined}
                  onChange={() => draftToggleKpi(id)}
                />
              );
            })}
          </div>
        </section>

        {/* Widgets — show enabled ones in their current order, hidden ones below */}
        <section>
          <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Widgets
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {/* Enabled widgets in their current (reordered) order */}
            {visibleWidgets.map((id, visIdx) => (
              <ToggleRow
                key={id}
                label={WIDGET_LABELS[id]}
                checked={true}
                onChange={() => draftToggleWidget(id)}
                showOrder={true}
                orderIdx={visIdx}
                orderTotal={visibleWidgets.length}
                onMoveUp={() => draftMoveWidget(id, 'up')}
                onMoveDown={() => draftMoveWidget(id, 'down')}
              />
            ))}
            {/* Hidden widgets appended at bottom */}
            {ALL_WIDGET_IDS.filter((id) => !visibleWidgets.includes(id)).map((id) => (
              <ToggleRow
                key={id}
                label={WIDGET_LABELS[id]}
                checked={false}
                onChange={() => draftToggleWidget(id)}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Footer */}
      <div style={{
        padding: '14px 20px',
        borderTop: '1px solid var(--color-border-default)',
        display: 'flex', flexDirection: 'column', gap: 8,
        flexShrink: 0,
      }}>
        <button
          onClick={saveLayout}
          style={{
            padding: '9px 0', width: '100%',
            border: 'none', borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary)',
            color: 'var(--color-text-inverse)',
            fontSize: 13, fontWeight: 600, cursor: 'pointer',
          }}
        >
          Save Layout
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={cancelEditMode}
            style={{
              flex: 1, padding: '7px 0',
              border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
              background: 'transparent', color: 'var(--color-text-secondary)',
              fontSize: 13, cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={resetLayout}
            style={{
              flex: 1, padding: '7px 0',
              border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-md)',
              background: 'transparent', color: 'var(--color-text-secondary)',
              fontSize: 13, cursor: 'pointer',
            }}
          >
            Reset Default
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── Toggle row ───────────────────────────────────────────────────────────────

function ToggleRow({
  label, checked, disabled, hint, onChange, showOrder, orderIdx, orderTotal, onMoveUp, onMoveDown,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  onChange: () => void;
  showOrder?: boolean;
  orderIdx?: number;
  orderTotal?: number;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '7px 10px',
      borderRadius: 'var(--radius-md)',
      background: checked ? 'var(--color-bg-muted)' : 'transparent',
      border: '1px solid var(--color-border-default)',
    }}>
      {/* Checkbox */}
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        style={{ width: 14, height: 14, flexShrink: 0, cursor: disabled ? 'default' : 'pointer', accentColor: 'var(--color-primary)' }}
      />
      <span style={{
        flex: 1, fontSize: 13, color: disabled ? 'var(--color-text-muted)' : 'var(--color-text-primary)',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>
        {label}
      </span>
      {hint && (
        <span style={{ fontSize: 10, color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{hint}</span>
      )}
      {showOrder && (
        <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
          <MiniArrowBtn
            label="▲"
            title="Move up"
            disabled={orderIdx === 0}
            onClick={onMoveUp}
          />
          <MiniArrowBtn
            label="▼"
            title="Move down"
            disabled={orderIdx === (orderTotal ?? 1) - 1}
            onClick={onMoveDown}
          />
        </div>
      )}
    </div>
  );
}

function MiniArrowBtn({ label, title, disabled, onClick }: { label: string; title: string; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      style={{
        width: 20, height: 20, padding: 0,
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-sm)',
        background: 'transparent',
        color: disabled ? 'var(--color-text-disabled, #cbd5e1)' : 'var(--color-text-secondary)',
        cursor: disabled ? 'default' : 'pointer',
        fontSize: 9, lineHeight: 1,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {label}
    </button>
  );
}
