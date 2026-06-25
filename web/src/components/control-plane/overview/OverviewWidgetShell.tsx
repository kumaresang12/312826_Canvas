import React, { useState } from 'react';

interface OverviewWidgetShellProps {
  title: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  /** Shown in edit mode */
  editMode?: boolean;
  widgetIndex?: number;
  widgetCount?: number;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onHide?: () => void;
  minHeight?: number;
  /** 'hidden' (default) clips overflowing content — use for grid-constrained widgets.
   *  'visible' lets content determine height — use for solo content widgets. */
  overflow?: 'hidden' | 'visible';
  style?: React.CSSProperties;
}

export default function OverviewWidgetShell({
  title,
  headerRight,
  children,
  editMode,
  widgetIndex = 0,
  widgetCount = 1,
  onMoveUp,
  onMoveDown,
  onHide,
  minHeight,
  overflow = 'hidden',
  style,
}: OverviewWidgetShellProps) {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div
      style={{
        background: 'var(--color-bg-panel)',
        border: `1px solid ${editMode ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
        borderRadius: 'var(--radius-lg, 12px)',
        display: 'flex',
        flexDirection: 'column',
        overflow,
        minHeight,
        ...style,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 16px',
          borderBottom: '1px solid var(--color-border-default)',
          gap: 8,
          flexShrink: 0,
        }}
      >
        <p style={{
          margin: 0,
          fontSize: 'var(--font-size-body, 0.875rem)',
          fontWeight: 600,
          color: 'var(--color-text-primary)',
        }}>
          {title}
        </p>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {headerRight}

          {editMode ? (
            /* Edit mode controls */
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <EditModeBtn
                label="▲"
                title="Move up"
                disabled={widgetIndex === 0}
                onClick={onMoveUp}
              />
              <EditModeBtn
                label="▼"
                title="Move down"
                disabled={widgetIndex === widgetCount - 1}
                onClick={onMoveDown}
              />
              <EditModeBtn
                label="Hide"
                title="Hide widget"
                onClick={onHide}
                danger
              />
            </div>
          ) : (
            /* Normal mode widget actions */
            <button
              onClick={() => setRefreshKey((k) => k + 1)}
              title="Refresh"
              style={iconBtnStyle}
            >
              ↺
            </button>
          )}
        </div>
      </div>

      {/* Body — height is determined by content; chart widgets declare their own
           fixed height via chartStyle, content widgets flow naturally */}
      <div key={refreshKey}>
        {children}
      </div>
    </div>
  );
}

const iconBtnStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  width: 26, height: 26,
  border: '1px solid var(--color-border-default)',
  borderRadius: 'var(--radius-sm)',
  background: 'transparent',
  color: 'var(--color-text-muted)',
  cursor: 'pointer',
  fontSize: 14,
};

function EditModeBtn({
  label, title, disabled, onClick, danger,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onClick?: () => void;
  danger?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '3px 8px',
        fontSize: 11,
        fontWeight: 500,
        border: `1px solid ${danger ? 'var(--color-danger, #ef4444)' : 'var(--color-border-default)'}`,
        borderRadius: 'var(--radius-sm)',
        background: hovered
          ? danger ? 'var(--color-danger-subtle, #fee2e2)' : 'var(--color-bg-muted)'
          : 'transparent',
        color: disabled
          ? 'var(--color-text-disabled, #cbd5e1)'
          : danger ? 'var(--color-danger, #ef4444)' : 'var(--color-text-secondary)',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {label}
    </button>
  );
}
