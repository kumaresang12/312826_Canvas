import React, { useMemo } from 'react';

import {
  MOCK_OVERVIEW_KPIS,
  MOCK_LATENCY_DISTRIBUTION,
  MOCK_REQUESTS_OVER_TIME,
} from '../../../mocks/controlPlane/mockOverview';
import type { KpiId, WidgetId } from '../../../stores/useOverviewStore';
import { useOverviewStore } from '../../../stores/useOverviewStore';
import AreaChart from '../shared/charts/AreaChart';
import BarChart from '../shared/charts/BarChart';
import OverviewCustomizeDrawer from './OverviewCustomizeDrawer';
import OverviewInsights from './OverviewInsights';
import OverviewKpiCard from './OverviewKpiCard';
import OverviewRecentErrors from './OverviewRecentErrors';
import OverviewSlowTraces from './OverviewSlowTraces';
import OverviewStatusSummary from './OverviewStatusSummary';
import OverviewTopAgents from './OverviewTopAgents';
import OverviewWidgetShell from './OverviewWidgetShell';

// ─── Widget titles ────────────────────────────────────────────────────────────

const WIDGET_TITLE: Record<WidgetId, string> = {
  requests_over_time:   'Requests Over Time',
  top_agents:           'Top Agents by Requests',
  status_summary:       'Status Summary',
  key_insights:         'Key Insights',
  recent_errors:        'Recent Errors',
  latency_distribution: 'Latency Distribution (All Traces)',
  slow_traces:          'Top Slow Traces',
};

// ─── Widget content ───────────────────────────────────────────────────────────

const requestsXData = MOCK_REQUESTS_OVER_TIME.map((p) => p.label);
const requestsData  = MOCK_REQUESTS_OVER_TIME.map((p) => p.value);
const latencyXData  = MOCK_LATENCY_DISTRIBUTION.map((d) => d.bucket);
const latencyData   = MOCK_LATENCY_DISTRIBUTION.map((d) => d.count);

function WidgetContent({ id }: { id: WidgetId }) {
  switch (id) {
    case 'requests_over_time':
      return (
        <AreaChart
          xData={requestsXData}
          series={[{ name: 'Requests', data: requestsData, color: '#6366f1' }]}
          chartStyle={{ height: 260, width: '100%' }}
          yAxisFormatter={(v) => `${(v / 1000).toFixed(0)}K`}
        />
      );
    case 'latency_distribution':
      return (
        <BarChart
          xData={latencyXData}
          series={[{ name: 'Traces', data: latencyData, color: '#6366f1' }]}
          chartStyle={{ height: 240, width: '100%' }}
          yAxisFormatter={(v) => `${(v / 1000).toFixed(0)}K`}
        />
      );
    case 'top_agents':      return <OverviewTopAgents />;
    case 'status_summary':  return <OverviewStatusSummary />;
    case 'key_insights':    return <OverviewInsights />;
    case 'recent_errors':   return <OverviewRecentErrors />;
    case 'slow_traces':     return <OverviewSlowTraces />;
    default:                return null;
  }
}

// ─── Layout grouping ──────────────────────────────────────────────────────────

type LayoutGroup =
  | { kind: 'solo'; id: WidgetId }
  | { kind: 'trio'; ids: WidgetId[] }
  | { kind: 'pair'; ids: WidgetId[] };

// Widgets in the same bucket render together in a multi-column row.
// Consecutive same-bucket widgets are grouped; order in visibleWidgets is preserved.
const WIDGET_BUCKET: Record<WidgetId, 'A' | 'B' | 'solo'> = {
  requests_over_time:   'A',
  top_agents:           'A',
  status_summary:       'A',
  key_insights:         'solo',
  recent_errors:        'B',
  latency_distribution: 'B',
  slow_traces:          'B',
};

function buildLayoutGroups(visibleWidgets: WidgetId[]): LayoutGroup[] {
  const groups: LayoutGroup[] = [];
  let i = 0;
  while (i < visibleWidgets.length) {
    const id = visibleWidgets[i];
    const bucket = WIDGET_BUCKET[id];
    if (bucket === 'solo') {
      groups.push({ kind: 'solo', id });
      i++;
    } else {
      const members: WidgetId[] = [];
      while (i < visibleWidgets.length && WIDGET_BUCKET[visibleWidgets[i]] === bucket) {
        members.push(visibleWidgets[i++]);
      }
      if (members.length >= 3)     groups.push({ kind: 'trio', ids: members });
      else if (members.length >= 2) groups.push({ kind: 'pair', ids: members });
      else                          groups.push({ kind: 'solo', id: members[0] });
    }
  }
  return groups;
}

// ─── GridWidget — widget inside a multi-column row ───────────────────────────

function GridWidget({
  id, visibleWidgets, editMode, draftMoveWidget, draftToggleWidget,
}: {
  id: WidgetId;
  visibleWidgets: WidgetId[];
  editMode: boolean;
  draftMoveWidget: (id: WidgetId, dir: 'up' | 'down') => void;
  draftToggleWidget: (id: WidgetId) => void;
}) {
  return (
    <OverviewWidgetShell
      title={WIDGET_TITLE[id]}
      minHeight={240}
      editMode={editMode}
      widgetIndex={visibleWidgets.indexOf(id)}
      widgetCount={visibleWidgets.length}
      onMoveUp={() => draftMoveWidget(id, 'up')}
      onMoveDown={() => draftMoveWidget(id, 'down')}
      onHide={() => draftToggleWidget(id)}
    >
      <WidgetContent id={id} />
    </OverviewWidgetShell>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function OverviewPage() {
  const {
    layout,
    draftLayout,
    isEditMode,
    enterEditMode,
    cancelEditMode,
    saveLayout,
    draftMoveWidget,
    draftToggleWidget,
  } = useOverviewStore();

  const activeLayout = isEditMode && draftLayout ? draftLayout : layout;
  const { visibleKpis, visibleWidgets } = activeLayout;

  const groups = useMemo(() => buildLayoutGroups(visibleWidgets), [visibleWidgets]);
  const kpis   = useMemo(
    () => MOCK_OVERVIEW_KPIS.filter((k) => visibleKpis.includes(k.id as KpiId)),
    [visibleKpis]
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        padding: '16px 24px 12px',
        borderBottom: '1px solid var(--color-border-default)',
        flexShrink: 0,
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12,
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Overview
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--color-text-secondary)' }}>
            Real-time health and performance of your AI applications
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {isEditMode ? (
            <>
              <button onClick={saveLayout} style={primaryBtn}>Save Layout</button>
              <button onClick={cancelEditMode} style={secondaryBtn}>Cancel</button>
            </>
          ) : (
            <button onClick={enterEditMode} style={secondaryBtn}>✦ Customize</button>
          )}
        </div>
      </div>

      {/* Edit mode banner */}
      {isEditMode && (
        <div style={{
          padding: '8px 24px',
          background: 'var(--color-primary-subtle, rgba(99,102,241,0.08))',
          borderBottom: '1px solid var(--color-border-default)',
          fontSize: 13, color: 'var(--color-primary)', fontWeight: 500,
          flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <span>✦</span>
          <span>Customize mode — use the panel on the right to show/hide widgets and reorder them.</span>
        </div>
      )}

      {/* Scrollable workspace */}
      <div style={{
        flex: 1, overflowY: 'auto', minHeight: 0,
        padding: '20px 24px',
        display: 'flex', flexDirection: 'column', gap: 16,
      }}>
        {/* KPI strip */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {kpis.map((kpi) => <OverviewKpiCard key={kpi.id} kpi={kpi} />)}
        </div>

        {/* Widget rows */}
        {groups.map((group, gi) => {
          if (group.kind === 'solo') {
            const { id } = group;
            return (
              <OverviewWidgetShell
                key={id}
                title={WIDGET_TITLE[id]}
                minHeight={id === 'key_insights' ? undefined : 240}
                overflow={id === 'key_insights' ? 'visible' : 'hidden'}
                editMode={isEditMode}
                widgetIndex={visibleWidgets.indexOf(id)}
                widgetCount={visibleWidgets.length}
                onMoveUp={() => draftMoveWidget(id, 'up')}
                onMoveDown={() => draftMoveWidget(id, 'down')}
                onHide={() => draftToggleWidget(id)}
              >
                <WidgetContent id={id} />
              </OverviewWidgetShell>
            );
          }

          if (group.kind === 'trio') {
            const [id0, id1, id2] = group.ids;
            return (
              <div key={gi} style={{ display: 'grid', gridTemplateColumns: '1fr 280px 220px', gap: 16 }}>
                <GridWidget id={id0} visibleWidgets={visibleWidgets} editMode={isEditMode} draftMoveWidget={draftMoveWidget} draftToggleWidget={draftToggleWidget} />
                <GridWidget id={id1} visibleWidgets={visibleWidgets} editMode={isEditMode} draftMoveWidget={draftMoveWidget} draftToggleWidget={draftToggleWidget} />
                <GridWidget id={id2} visibleWidgets={visibleWidgets} editMode={isEditMode} draftMoveWidget={draftMoveWidget} draftToggleWidget={draftToggleWidget} />
              </div>
            );
          }

          if (group.kind === 'pair') {
            const [id0, id1] = group.ids;
            return (
              <div key={gi} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <GridWidget id={id0} visibleWidgets={visibleWidgets} editMode={isEditMode} draftMoveWidget={draftMoveWidget} draftToggleWidget={draftToggleWidget} />
                <GridWidget id={id1} visibleWidgets={visibleWidgets} editMode={isEditMode} draftMoveWidget={draftMoveWidget} draftToggleWidget={draftToggleWidget} />
              </div>
            );
          }

          return null;
        })}
      </div>

      {isEditMode && <OverviewCustomizeDrawer />}
    </div>
  );
}

const primaryBtn: React.CSSProperties = {
  padding: '7px 16px', border: 'none',
  borderRadius: 'var(--radius-md)',
  background: 'var(--color-primary)', color: 'var(--color-text-inverse)',
  fontSize: 13, fontWeight: 600, cursor: 'pointer',
};

const secondaryBtn: React.CSSProperties = {
  padding: '7px 14px', border: '1px solid var(--color-border-default)',
  borderRadius: 'var(--radius-md)', background: 'transparent',
  color: 'var(--color-text-secondary)', fontSize: 13, fontWeight: 500, cursor: 'pointer',
};
