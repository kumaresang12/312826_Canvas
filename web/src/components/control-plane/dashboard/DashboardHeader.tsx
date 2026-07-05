import React, { useState } from 'react';
import { RiAddLine, RiRefreshLine, RiRestartLine } from 'react-icons/ri';

import type { Dashboard, TimeRangePreset } from '../../../types/controlPlane';
import TimeRangePicker from '../filters/TimeRangePicker';

interface DashboardHeaderProps {
  dashboard: Dashboard;
  timeRangePreset: TimeRangePreset;
  onTimeRangeChange: (preset: TimeRangePreset) => void;
  onRefresh?: () => void;
  onAddWidget?: () => void;
  onResetToDefault?: () => void;
}

export default function DashboardHeader({
  dashboard,
  timeRangePreset,
  onTimeRangeChange,
  onRefresh,
  onAddWidget,
  onResetToDefault,
}: DashboardHeaderProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        height: 'var(--size-header-height, 56px)',
        borderBottom: '1px solid var(--color-border-light)',
        flexShrink: 0,
        background: 'var(--color-bg-default)',
        gap: 12,
      }}
    >
      {/* Left: title + description */}
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
        <h2
          style={{
            margin: 0,
            fontSize: 'var(--font-size-body-lg)',
            fontWeight: 600,
            color: 'var(--color-text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            lineHeight: 1.3,
          }}
        >
          {dashboard.title}
        </h2>
        {dashboard.description && (
          <p
            style={{
              margin: 0,
              fontSize: 'var(--font-size-body-sm)',
              color: 'var(--color-text-secondary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {dashboard.description}
          </p>
        )}
      </div>

      {/* Right: controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <TimeRangePicker value={timeRangePreset} onChange={onTimeRangeChange} />

        {onAddWidget && (
          <button
            onClick={onAddWidget}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '6px 14px',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              background: 'var(--color-primary)',
              color: 'var(--color-text-inverse)',
              fontSize: 'var(--font-size-body-sm)',
              fontWeight: 600,
              cursor: 'pointer',
              flexShrink: 0,
              transition: 'opacity var(--transition-fast)',
            }}
            onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '0.88')}
            onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '1')}
          >
            <RiAddLine size={15} />
            Add Widget
          </button>
        )}

        {onResetToDefault && (
          confirming ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                Reset all widgets?
              </span>
              <button
                onClick={() => { onResetToDefault(); setConfirming(false); }}
                style={{
                  padding: '5px 12px',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--color-danger)',
                  color: 'var(--color-text-inverse)',
                  fontSize: 'var(--font-size-body-sm)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Yes, reset
              </button>
              <button
                onClick={() => setConfirming(false)}
                style={{
                  padding: '5px 12px',
                  border: '1px solid var(--color-border-default)',
                  borderRadius: 'var(--radius-md)',
                  background: 'transparent',
                  color: 'var(--color-text-secondary)',
                  fontSize: 'var(--font-size-body-sm)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              title="Reset dashboard to default"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 32,
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-md)',
                background: 'transparent',
                cursor: 'pointer',
                color: 'var(--color-text-secondary)',
                transition: 'color 120ms, border-color 120ms',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-danger)';
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-danger)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-secondary)';
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
              }}
            >
              <RiRestartLine size={15} />
            </button>
          )
        )}

        <button
          onClick={onRefresh}
          title="Refresh"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 32,
            height: 32,
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            background: 'transparent',
            cursor: 'pointer',
            color: 'var(--color-text-secondary)',
            transition: 'color 120ms, border-color 120ms',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-primary)';
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border-default)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-secondary)';
          }}
        >
          <RiRefreshLine size={15} />
        </button>

      </div>
    </div>
  );
}
