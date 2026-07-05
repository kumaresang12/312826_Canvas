import React from 'react';
import { MOCK_TOWERS } from '../../../mocks/controlPlane/mockRbac';

const TOWER_COLORS: Record<string, string> = {
  EM:        'var(--color-primary)',
  Construct: 'var(--color-success)',
  IH:        'var(--color-info)',
  MP:        'var(--color-warning)',
};

export default function TowerRegistry() {
  return (
    <div style={{ padding: 'var(--spacing-24)', overflowY: 'auto', flex: 1 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-body-lg)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
            Tower Registry
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
            Manage AI platform towers and their AD group mappings
          </p>
        </div>
        <button
          style={{
            background: 'var(--color-primary)',
            color: 'var(--color-text-inverse)',
            border: 'none',
            padding: '7px 16px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          + Add Tower
        </button>
      </div>

      {/* Tower Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
        gap: 'var(--spacing-16)',
      }}>
        {MOCK_TOWERS.map((tower) => {
          const accentColor = TOWER_COLORS[tower.code] ?? 'var(--color-primary)';
          return (
            <div
              key={tower.id}
              style={{
                background: 'var(--color-bg-panel)',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                display: 'flex',
              }}
            >
              {/* Colored left border */}
              <div style={{ width: 4, background: accentColor, flexShrink: 0 }} />

              <div style={{ padding: 'var(--spacing-20)', flex: 1 }}>
                {/* Top row: code badge + status */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <span style={{
                    padding: '2px 10px',
                    borderRadius: 'var(--radius-full)',
                    background: accentColor,
                    color: 'var(--color-text-inverse)',
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                  }}>
                    {tower.code}
                  </span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    fontSize: 10,
                    fontWeight: 600,
                    background: tower.status === 'active' ? 'var(--color-success-subtle)' : 'var(--color-bg-muted)',
                    color: tower.status === 'active' ? 'var(--color-success)' : 'var(--color-text-muted)',
                  }}>
                    {tower.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* Name */}
                <h3 style={{ margin: '0 0 6px', fontSize: 'var(--font-size-body-md)', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {tower.name}
                </h3>

                {/* Description */}
                <p style={{ margin: '0 0 14px', fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                  {tower.description}
                </p>

                {/* AD Group chip */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                  <span style={{ fontSize: 11, color: 'var(--color-text-muted)', fontWeight: 500 }}>AD Group:</span>
                  <span style={{
                    padding: '2px 8px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--color-bg-muted)',
                    color: 'var(--color-text-secondary)',
                    fontSize: 11,
                    fontWeight: 500,
                    fontFamily: 'monospace',
                  }}>
                    {tower.adGroup}
                  </span>
                </div>

                {/* View details link */}
                <button
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'var(--color-primary)',
                    fontSize: 'var(--font-size-body-sm)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  View Details →
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
