import React, { useEffect, useRef, useState } from 'react';
import { RiArrowDownSLine, RiTimeLine } from 'react-icons/ri';

import type { TimeRangePreset } from '../../../types/controlPlane';

interface TimeRangeOption {
  preset: TimeRangePreset;
  label: string;
}

const PRESETS: TimeRangeOption[] = [
  { preset: '1h', label: 'Last 1 hour' },
  { preset: '6h', label: 'Last 6 hours' },
  { preset: '24h', label: 'Last 24 hours' },
  { preset: '7d', label: 'Last 7 days' },
  { preset: '30d', label: 'Last 30 days' },
];

interface TimeRangePickerProps {
  value: TimeRangePreset;
  onChange: (preset: TimeRangePreset) => void;
}

export default function TimeRangePicker({ value, onChange }: TimeRangePickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const current = PRESETS.find((p) => p.preset === value);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 12px',
          background: 'var(--color-bg-canvas, #f8fafc)',
          border: '1px solid var(--color-border-default, #e2e8f0)',
          borderRadius: 6,
          fontSize: 13,
          fontWeight: 500,
          color: 'var(--color-text-primary, #1e293b)',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <RiTimeLine size={14} />
        {current?.label ?? value}
        <RiArrowDownSLine size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: '0.2s' }} />
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            right: 0,
            minWidth: 160,
            background: 'var(--color-bg-panel, #ffffff)',
            border: '1px solid var(--color-border-default, #e2e8f0)',
            borderRadius: 8,
            boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
            zIndex: 50,
            overflow: 'hidden',
          }}
        >
          {PRESETS.map((p) => (
            <button
              key={p.preset}
              onClick={() => {
                onChange(p.preset);
                setOpen(false);
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '8px 14px',
                fontSize: 13,
                fontWeight: p.preset === value ? 600 : 400,
                color:
                  p.preset === value
                    ? 'var(--color-primary, #6366f1)'
                    : 'var(--color-text-primary, #1e293b)',
                background: p.preset === value ? 'var(--color-bg-canvas, #f8fafc)' : 'transparent',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
