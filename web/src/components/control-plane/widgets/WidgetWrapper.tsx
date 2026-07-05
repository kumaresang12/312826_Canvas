import React, { Suspense, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import {
  RiCloseLine,
  RiDeleteBinLine,
  RiEdit2Line,
  RiFullscreenLine,
  RiMoreLine,
  RiRefreshLine,
} from 'react-icons/ri';

import { useWidgetData } from '../../../hooks/useWidgetData';
import type { Alert, DataSourceType, MetricQueryResponse, ScalarValue, Slo, ThresholdLine, Widget } from '../../../types/controlPlane';
import { WIDGET_REGISTRY } from './widgetRegistry';

// ─── Skeleton / Error states ──────────────────────────────────────────────────

function WidgetSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-3 h-full animate-pulse">
      <div className="h-4 w-1/3 rounded bg-bg-muted" />
      <div className="flex-1 min-h-0 rounded bg-bg-muted" />
    </div>
  );
}

function WidgetError({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-full p-4">
      <p className="text-danger text-body-sm text-center">{message}</p>
    </div>
  );
}

// ─── Public prop type used by widget components ───────────────────────────────

export interface WidgetComponentProps {
  widget: Widget;
  metricData: MetricQueryResponse | null;
  scalarData: ScalarValue | null;
  alerts: Alert[];
  slos: Slo[];
  tableData: Record<string, unknown>[];
}

// ─── Widget content (data fetching) ──────────────────────────────────────────

function WidgetContent({ widget, refreshKey }: { widget: Widget; refreshKey: number }) {
  const { metricData, scalarData, alerts, slos, tableData, isLoading, error } =
    useWidgetData(`${widget.id}-${refreshKey}`, widget.queryConfig);

  const WidgetComponent = WIDGET_REGISTRY[widget.type];

  if (isLoading) return <WidgetSkeleton />;
  if (error) return <WidgetError message={error} />;
  if (!WidgetComponent) {
    return <WidgetError message={`Unknown widget type: ${widget.type}`} />;
  }

  return (
    <WidgetComponent
      widget={widget}
      metricData={metricData}
      scalarData={scalarData}
      alerts={alerts}
      slos={slos}
      tableData={tableData}
    />
  );
}

// ─── Action menu ──────────────────────────────────────────────────────────────

interface ActionMenuItem {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}

function ActionMenu({
  items,
  anchorRect,
  onClose,
}: {
  items: ActionMenuItem[];
  anchorRect: DOMRect;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [onClose]);

  // Position below-right of the anchor button, using viewport coords
  const top = anchorRect.bottom + 4;
  const right = window.innerWidth - anchorRect.right;

  return ReactDOM.createPortal(
    <div
      ref={ref}
      style={{
        position: 'fixed',
        top,
        right,
        minWidth: 160,
        background: 'var(--color-bg-panel)',
        border: '1px solid var(--color-border-default)',
        borderRadius: 'var(--radius-lg)',
        boxShadow: 'var(--shadow-dropdown)',
        zIndex: 'var(--z-dropdown)',
        padding: 4,
        overflow: 'hidden',
      }}
    >
      {items.map((item) => (
        <button
          key={item.label}
          onClick={() => { item.onClick(); onClose(); }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            padding: '7px 10px',
            border: 'none',
            background: 'transparent',
            color: item.danger ? 'var(--color-danger)' : 'var(--color-text-secondary)',
            fontSize: 'var(--font-size-body-sm)',
            cursor: 'pointer',
            textAlign: 'left',
            borderRadius: 'var(--radius-md)',
            transition: 'background var(--transition-fast), color var(--transition-fast)',
          }}
          onMouseEnter={(e) => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = item.danger ? 'var(--color-danger-light)' : 'var(--color-bg-muted)';
            el.style.color = item.danger ? 'var(--color-danger)' : 'var(--color-text-primary)';
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget as HTMLButtonElement;
            el.style.background = 'transparent';
            el.style.color = item.danger ? 'var(--color-danger)' : 'var(--color-text-secondary)';
          }}
        >
          <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            {item.icon}
          </span>
          {item.label}
        </button>
      ))}
    </div>,
    document.body
  );
}

// ─── Data source badge ────────────────────────────────────────────────────────

const DATA_SOURCE_COLORS: Record<DataSourceType, { bg: string; text: string }> = {
  rai:         { bg: 'var(--color-primary-light)', text: 'var(--color-primary)' },
  prometheus:  { bg: 'var(--color-warning-light)', text: 'var(--color-warning)' },
  splunk:      { bg: 'var(--color-success-light)',  text: 'var(--color-success)' },
  servicenow:  { bg: 'var(--color-info-light)',     text: 'var(--color-info)' },
  datadog:     { bg: 'var(--color-warning-light)', text: 'var(--color-warning)' },
  custom:      { bg: 'var(--color-bg-muted)',       text: 'var(--color-text-muted)' },
};

function DataSourceBadge({ type, name }: { type: DataSourceType; name: string }) {
  const colors = DATA_SOURCE_COLORS[type] ?? DATA_SOURCE_COLORS.custom;
  return (
    <span
      title={`Data source: ${name}`}
      style={{
        flexShrink: 0,
        padding: '1px 6px',
        borderRadius: 'var(--radius-sm)',
        fontSize: 10,
        fontWeight: 600,
        letterSpacing: '0.02em',
        background: colors.bg,
        color: colors.text,
        lineHeight: '16px',
        whiteSpace: 'nowrap',
      }}
    >
      {name}
    </span>
  );
}

// ─── Configure modal ──────────────────────────────────────────────────────────

const CHART_TYPES = new Set(['line-chart', 'area-chart', 'bar-chart']);

function ConfigureModal({
  widget,
  onSave,
  onClose,
}: {
  widget: Widget;
  onSave: (title: string, metricName: string, thresholds: ThresholdLine[]) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(widget.title);
  const [metricName, setMetricName] = useState(widget.queryConfig.metricName);
  const [thresholds, setThresholds] = useState<ThresholdLine[]>(
    widget.displayConfig?.thresholds ?? []
  );

  function addThreshold() {
    setThresholds((prev) => [...prev, { value: 0, label: '', color: '#f59e0b' }]);
  }

  function updateThreshold(i: number, patch: Partial<ThresholdLine>) {
    setThresholds((prev) => prev.map((t, idx) => (idx === i ? { ...t, ...patch } : t)));
  }

  function removeThreshold(i: number) {
    setThresholds((prev) => prev.filter((_, idx) => idx !== i));
  }

  const showThresholds = CHART_TYPES.has(widget.type);

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--color-bg-overlay)',
          zIndex: 'var(--z-modal-backdrop)',
        }}
      />
      {/* Modal */}
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 400,
          maxWidth: 'calc(100vw - 32px)',
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-xl)',
          zIndex: 'var(--z-modal)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--spacing-16) var(--spacing-20)',
            borderBottom: '1px solid var(--color-border-default)',
          }}
        >
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Configure Widget
          </p>
          <button
            onClick={onClose}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 28, height: 28,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
            }}
          >
            <RiCloseLine size={14} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 'var(--spacing-20)', display: 'flex', flexDirection: 'column', gap: 'var(--spacing-16)' }}>
          {/* Title */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Widget Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)',
                background: 'var(--color-bg-elevated)',
                outline: 'none',
                width: '100%',
                boxSizing: 'border-box',
                transition: 'border-color var(--transition-fast)',
              }}
              onFocus={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-primary)')}
              onBlur={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-border-default)')}
            />
          </div>

          {/* Metric key */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
              Metric Key
            </label>
            <input
              type="text"
              value={metricName}
              onChange={(e) => setMetricName(e.target.value)}
              style={{
                padding: '8px 12px',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                fontSize: 'var(--font-size-body-sm)',
                color: 'var(--color-text-primary)',
                background: 'var(--color-bg-elevated)',
                outline: 'none',
                width: '100%',
                boxSizing: 'border-box',
                fontFamily: 'var(--font-family-monospace)',
                transition: 'border-color var(--transition-fast)',
              }}
              onFocus={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-primary)')}
              onBlur={(e) => ((e.currentTarget as HTMLInputElement).style.borderColor = 'var(--color-border-default)')}
            />
            <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
              Widget type: <strong style={{ color: 'var(--color-text-secondary)' }}>{widget.type}</strong>
            </p>
          </div>

          {/* Threshold lines — chart widgets only */}
          {showThresholds && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={{ fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                  Threshold Lines
                </label>
                <button
                  onClick={addThreshold}
                  style={{
                    fontSize: 11, padding: '3px 10px',
                    border: '1px solid var(--color-border-default)',
                    borderRadius: 'var(--radius-md)',
                    background: 'transparent',
                    color: 'var(--color-primary)',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  + Add
                </button>
              </div>
              {thresholds.length === 0 && (
                <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                  No thresholds. Add one to show a reference line on the chart.
                </p>
              )}
              {thresholds.map((t, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 40px 24px', gap: 6, alignItems: 'center' }}>
                  <input
                    type="number"
                    value={t.value}
                    onChange={(e) => updateThreshold(i, { value: Number(e.target.value) })}
                    placeholder="Value"
                    style={{
                      padding: '6px 8px', border: '1px solid var(--color-border-default)',
                      borderRadius: 'var(--radius-md)', fontSize: 12,
                      color: 'var(--color-text-primary)', background: 'var(--color-bg-elevated)',
                      outline: 'none', width: '100%', boxSizing: 'border-box',
                    }}
                  />
                  <input
                    type="text"
                    value={t.label ?? ''}
                    onChange={(e) => updateThreshold(i, { label: e.target.value })}
                    placeholder="Label (e.g. SLA target)"
                    style={{
                      padding: '6px 8px', border: '1px solid var(--color-border-default)',
                      borderRadius: 'var(--radius-md)', fontSize: 12,
                      color: 'var(--color-text-primary)', background: 'var(--color-bg-elevated)',
                      outline: 'none', width: '100%', boxSizing: 'border-box',
                    }}
                  />
                  <input
                    type="color"
                    value={t.color ?? '#f59e0b'}
                    onChange={(e) => updateThreshold(i, { color: e.target.value })}
                    style={{ width: '100%', height: 30, border: 'none', borderRadius: 4, cursor: 'pointer', padding: 0 }}
                  />
                  <button
                    onClick={() => removeThreshold(i)}
                    style={{
                      width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      border: 'none', background: 'transparent', color: 'var(--color-danger)',
                      cursor: 'pointer', fontSize: 16, lineHeight: 1,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            padding: 'var(--spacing-12) var(--spacing-20)',
            borderTop: '1px solid var(--color-border-default)',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '7px 16px',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 500,
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={() => onSave(title.trim() || widget.title, metricName.trim() || widget.queryConfig.metricName, thresholds)}
            style={{
              padding: '7px 18px',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 600,
              color: 'var(--color-text-inverse)',
              cursor: 'pointer',
            }}
          >
            Save
          </button>
        </div>
      </div>
    </>
  );
}

// ─── Fullscreen overlay ───────────────────────────────────────────────────────

function FullscreenOverlay({
  widget,
  refreshKey,
  onClose,
}: {
  widget: Widget;
  refreshKey: number;
  onClose: () => void;
}) {
  // Close on Escape
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, [onClose]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--color-bg-overlay)',
        zIndex: 'var(--z-modal-backdrop)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--spacing-32)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 1100,
          height: '80vh',
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-xl)',
          zIndex: 'var(--z-modal)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Fullscreen header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 'var(--spacing-12) var(--spacing-20)',
            borderBottom: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
        >
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
            {widget.title}
          </p>
          <button
            onClick={onClose}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: 30, height: 30,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: 'transparent',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
            }}
          >
            <RiCloseLine size={15} />
          </button>
        </div>

        {/* Fullscreen body */}
        <div style={{ flex: 1, minHeight: 0 }}>
          <Suspense fallback={<WidgetSkeleton />}>
            <WidgetContent widget={widget} refreshKey={refreshKey} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}

// ─── Widget wrapper props ─────────────────────────────────────────────────────

interface WidgetWrapperProps {
  widget: Widget;
  onRemove?: () => void;
  onUpdate?: (patch: Partial<Pick<Widget, 'title' | 'queryConfig' | 'displayConfig'>>) => void;
}

// ─── Main WidgetWrapper ───────────────────────────────────────────────────────

export default function WidgetWrapper({ widget, onRemove, onUpdate }: WidgetWrapperProps) {
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuAnchorRect, setMenuAnchorRect] = useState<DOMRect | null>(null);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [showConfigure, setShowConfigure] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const menuItems: ActionMenuItem[] = [
    {
      icon: <RiFullscreenLine size={14} />,
      label: 'Fullscreen',
      onClick: () => setShowFullscreen(true),
    },
    {
      icon: <RiRefreshLine size={14} />,
      label: 'Refresh',
      onClick: () => setRefreshKey((k) => k + 1),
    },
    {
      icon: <RiEdit2Line size={14} />,
      label: 'Configure',
      onClick: () => setShowConfigure(true),
    },
    ...(onRemove
      ? [{
          icon: <RiDeleteBinLine size={14} />,
          label: 'Remove',
          danger: true,
          onClick: onRemove,
        }]
      : []),
  ];

  return (
    <>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => { setHovered(false); }}
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          width: '100%',
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-md)',
          overflow: 'visible',
          position: 'relative',
          transition: 'border-color var(--transition-fast), box-shadow var(--transition-fast)',
          boxShadow: hovered ? 'var(--shadow-card)' : 'none',
        }}
      >
        {/* ── Widget Header — also the drag handle for react-grid-layout ── */}
        <div
          className="rgl-drag-handle"
          style={{
            padding: '7px 10px 7px 14px',
            borderBottom: '1px solid var(--color-border-light)',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            cursor: 'grab',
            userSelect: 'none',
          }}
        >
          <p
            style={{
              margin: 0,
              flex: 1,
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 500,
              color: 'var(--color-text-secondary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {widget.title}
          </p>

          {widget.dataSource && (
            <DataSourceBadge type={widget.dataSource.type} name={widget.dataSource.name} />
          )}

          {/* ⋮ menu button — visible on hover */}
          <button
            ref={menuBtnRef}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              const rect = menuBtnRef.current?.getBoundingClientRect() ?? null;
              setMenuAnchorRect(rect);
              setMenuOpen((o) => !o);
            }}
            title="Widget actions"
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 24,
              height: 24,
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-md)',
              background: menuOpen ? 'var(--color-bg-muted)' : 'transparent',
              color: 'var(--color-text-secondary)',
              cursor: 'pointer',
              opacity: hovered || menuOpen ? 1 : 0,
              transition: 'opacity var(--transition-fast), background var(--transition-fast)',
              pointerEvents: hovered || menuOpen ? 'auto' : 'none',
            }}
          >
            <RiMoreLine size={13} />
          </button>

          {menuOpen && menuAnchorRect && (
            <ActionMenu
              items={menuItems}
              anchorRect={menuAnchorRect}
              onClose={() => setMenuOpen(false)}
            />
          )}
        </div>

        {/* ── Widget Body ─────────────────────────────────────── */}
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: '0 0 var(--radius-md) var(--radius-md)' }}>
          <Suspense fallback={<WidgetSkeleton />}>
            <WidgetContent widget={widget} refreshKey={refreshKey} />
          </Suspense>
        </div>

      </div>

      {/* ── Fullscreen overlay — portalled to document.body ──────── */}
      {showFullscreen && ReactDOM.createPortal(
        <FullscreenOverlay
          widget={widget}
          refreshKey={refreshKey}
          onClose={() => setShowFullscreen(false)}
        />,
        document.body
      )}

      {/* ── Configure modal — portalled to document.body ─────────── */}
      {showConfigure && ReactDOM.createPortal(
        <ConfigureModal
          widget={widget}
          onSave={(title, metricName, thresholds) => {
            onUpdate?.({ title, queryConfig: { ...widget.queryConfig, metricName }, displayConfig: { ...widget.displayConfig, thresholds } });
            setShowConfigure(false);
          }}
          onClose={() => setShowConfigure(false)}
        />,
        document.body
      )}
    </>
  );
}
