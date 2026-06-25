import React from 'react';

import type { InsightSeverity, KeyInsight } from '../../../mocks/controlPlane/mockOverview';
import { MOCK_KEY_INSIGHTS } from '../../../mocks/controlPlane/mockOverview';
import { navigateCPSection } from '../utils/navigateSection';

function severityIcon(s: InsightSeverity): string {
  if (s === 'critical') return '🔴';
  if (s === 'warning')  return '🟠';
  if (s === 'positive') return '🟢';
  return '🔵';
}

function severityBorder(s: InsightSeverity): string {
  if (s === 'critical') return 'var(--color-danger, #ef4444)';
  if (s === 'warning')  return 'var(--color-warning, #f59e0b)';
  if (s === 'positive') return 'var(--color-success, #22c55e)';
  return 'var(--color-info, #6366f1)';
}

function severityBg(s: InsightSeverity): string {
  if (s === 'critical') return '#fef2f2';
  if (s === 'warning')  return '#fffbeb';
  if (s === 'positive') return '#f0fdf4';
  return '#eef2ff';
}

interface InsightCardProps {
  insight: KeyInsight;
}

function InsightCard({ insight }: InsightCardProps) {
  function handleCta() {
    navigateCPSection(insight.ctaSection);
  }

  return (
    <div
      style={{
        padding: '14px 16px',
        background: severityBg(insight.severity),
        border: `1px solid ${severityBorder(insight.severity)}44`,
        borderLeft: `3px solid ${severityBorder(insight.severity)}`,
        borderRadius: 'var(--radius-lg, 12px)',
        boxSizing: 'border-box',
      }}
    >
      {/* Title row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <span style={{ fontSize: 14, lineHeight: 1 }}>{severityIcon(insight.severity)}</span>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--color-text-primary)' }}>
          {insight.title}
        </p>
      </div>
      {/* Body */}
      <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
        {insight.body}
      </p>
      {/* CTA */}
      <button
        onClick={handleCta}
        style={{
          display: 'block',
          padding: 0, border: 'none', background: 'transparent',
          color: severityBorder(insight.severity),
          fontSize: 12, fontWeight: 600, cursor: 'pointer',
        }}
      >
        {insight.ctaLabel} →
      </button>
    </div>
  );
}

export default function OverviewInsights() {
  return (
    <div style={{
      padding: '14px 16px',
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
      gap: 12,
    }}>
      {MOCK_KEY_INSIGHTS.map((insight) => (
        <InsightCard key={insight.id} insight={insight} />
      ))}
    </div>
  );
}
