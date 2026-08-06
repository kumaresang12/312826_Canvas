import React, { useId } from 'react';
import { InfoIcon } from '../../StudioIcons';

export const modelFieldStack = {
  display: 'flex',
  flexDirection: 'column',
  gap: '1.25rem',
  width: '100%',
} as const;

export const parseModelNumber = (raw: string, fallback: number) => {
  const next = Number(raw);
  return Number.isFinite(next) ? next : fallback;
};

export const LabelWithInfo: React.FC<{ text: string; htmlFor?: string }> = ({ text, htmlFor }) => (
  <label htmlFor={htmlFor} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
    {text}
    <span
      title={text}
      style={{ display: 'inline-flex', color: 'var(--color-fg-quaternary, #9ca3af)' }}
    >
      <InfoIcon />
    </span>
  </label>
);

/** Brand-filled range — canvas-ui has no Slider export yet. */
export const SimilaritySlider: React.FC<{
  value: number;
  onChange: (value: number) => void;
}> = ({ value, onChange }) => {
  const sliderId = useId();
  const percent = Math.min(100, Math.max(0, value * 100));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <LabelWithInfo text="Similarity Threshold" htmlFor={sliderId} />
      <p
        style={{
          margin: 0,
          fontSize: 12,
          lineHeight: 1.45,
          color: 'var(--color-text-secondary, #64748b)',
        }}
      >
        Set the minimum similarity score for retrieved content. Low-scoring matches are ignored.
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={value}
          aria-label="Similarity Threshold"
          aria-valuemin={0}
          aria-valuemax={1}
          aria-valuenow={value}
          onChange={(e) => onChange(parseModelNumber(e.target.value, value))}
          style={{
            flex: 1,
            minWidth: 0,
            height: 6,
            margin: 0,
            appearance: 'none',
            WebkitAppearance: 'none',
            borderRadius: 999,
            accentColor: 'var(--color-fg-brand-primary, #46afb8)',
            background: `linear-gradient(to right, var(--color-fg-brand-primary, #46afb8) 0%, var(--color-fg-brand-primary, #46afb8) ${percent}%, var(--color-bg-quaternary, #e5e7eb) ${percent}%, var(--color-bg-quaternary, #e5e7eb) 100%)`,
            cursor: 'pointer',
          }}
        />
        <span
          data-testid="studio-similarity-value"
          style={{
            flexShrink: 0,
            minWidth: '2.5rem',
            textAlign: 'right',
            fontSize: 13,
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
            color: 'var(--color-text-primary, #0f172a)',
          }}
        >
          {value.toFixed(2)}
        </span>
      </div>
    </div>
  );
};
