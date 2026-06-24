import React from 'react';

export interface InlineBarListItem {
  label: string;
  value: number;
  displayValue?: string;
  color?: string;
}

export interface InlineBarListProps {
  items: InlineBarListItem[];
  maxValue?: number;
}

export default function InlineBarList({ items, maxValue }: InlineBarListProps) {
  const max = maxValue ?? Math.max(...items.map((i) => i.value));

  return (
    <div>
      {items.map((item, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            marginBottom: 8,
          }}
        >
          <span
            style={{
              width: 120,
              fontSize: 13,
              color: 'var(--color-text-secondary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {item.label}
          </span>
          <div
            style={{
              flex: 1,
              height: 8,
              background: 'var(--color-bg-muted)',
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${(item.value / max) * 100}%`,
                background: item.color ?? 'var(--color-primary)',
                borderRadius: 4,
                transition: 'width 0.3s',
              }}
            />
          </div>
          <span
            style={{
              width: 48,
              textAlign: 'right',
              fontSize: 13,
              color: 'var(--color-text-primary)',
              fontWeight: 500,
              flexShrink: 0,
            }}
          >
            {item.displayValue ?? String(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}
