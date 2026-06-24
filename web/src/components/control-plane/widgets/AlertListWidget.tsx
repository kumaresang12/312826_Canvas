import React from 'react';
import { RiAlarmWarningLine, RiCheckboxCircleLine, RiErrorWarningLine, RiInformationLine } from 'react-icons/ri';

import type { Alert, AlertSeverity } from '../../../types/controlPlane';
import type { WidgetComponentProps } from './WidgetWrapper';

const SEVERITY_CONFIG: Record<
  AlertSeverity,
  { label: string; bg: string; text: string; border: string }
> = {
  critical: { label: 'CRIT', bg: '#fef2f2', text: '#dc2626', border: '#fca5a5' },
  high: { label: 'HIGH', bg: '#fff7ed', text: '#ea580c', border: '#fdba74' },
  medium: { label: 'MED', bg: '#fffbeb', text: '#d97706', border: '#fcd34d' },
  low: { label: 'LOW', bg: '#f0fdf4', text: '#16a34a', border: '#86efac' },
  info: { label: 'INFO', bg: '#eff6ff', text: '#2563eb', border: '#93c5fd' },
};

function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  const cfg = SEVERITY_CONFIG[severity];
  return (
    <span
      style={{
        padding: '1px 6px',
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 700,
        background: cfg.bg,
        color: cfg.text,
        border: `1px solid ${cfg.border}`,
        flexShrink: 0,
      }}
    >
      {cfg.label}
    </span>
  );
}

function StatusIcon({ status }: { status: Alert['status'] }) {
  if (status === 'resolved') return <RiCheckboxCircleLine size={14} color="#16a34a" />;
  if (status === 'firing') return <RiAlarmWarningLine size={14} color="#dc2626" />;
  if (status === 'acknowledged') return <RiErrorWarningLine size={14} color="#d97706" />;
  return <RiInformationLine size={14} color="#64748b" />;
}

function timeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function AlertListWidget({ alerts }: WidgetComponentProps) {
  if (!alerts || alerts.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-text-secondary text-body-sm">No alerts</p>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '4px 0' }}>
      {alerts.map((alert) => (
        <div
          key={alert.id}
          style={{
            padding: '8px 12px',
            borderBottom: '1px solid var(--color-border-light, #f1f5f9)',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <StatusIcon status={alert.status} />
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: 'var(--color-text-primary, #1e293b)',
                flex: 1,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {alert.name}
            </span>
            <SeverityBadge severity={alert.severity} />
          </div>
          <p
            style={{
              fontSize: 11,
              color: 'var(--color-text-secondary, #64748b)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              margin: 0,
            }}
          >
            {alert.message}
          </p>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8' }}>
            <span>{alert.source}</span>
            <span>{timeAgo(alert.firedAt)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
